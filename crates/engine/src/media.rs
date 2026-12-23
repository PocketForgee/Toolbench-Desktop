//! Audio and video through FFmpeg's own programs (LGPL builds: third_party/ffmpeg), run as child
//! processes. A crash or a stuck encode can't take the app down, cancel is a kill (the half-written file is then
//! deleted by the caller), and progress comes from `-progress pipe:1` (out_time against the duration).

use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use crate::Error;

pub struct Ff {
    pub ffmpeg: PathBuf,
    pub ffprobe: PathBuf,
    /// Android: the app's native library folder, where FFmpeg's own .so files are too.
    lib_dir: Option<PathBuf>,
}

/// Where FFmpeg is. Android: packed as libffmpeg.so/libffprobe.so beside our library, which Android extracts to
/// the app's native library folder (the only place an app may run programs from). Desktop: next to the app, else
/// on PATH (the tests use the developer's own FFmpeg).
pub fn locate() -> Result<Ff, Error> {
    #[cfg(target_os = "android")]
    {
        let maps = std::fs::read_to_string("/proc/self/maps")?;
        let dir = maps
            .lines()
            .filter_map(|l| l.split_whitespace().last())
            .find(|p| p.ends_with("/libtoolkit_lib.so"))
            .and_then(|p| Path::new(p).parent())
            .map(Path::to_path_buf)
            .ok_or_else(|| Error::Engine("the app's library folder wasn't found".into()))?;
        let ff = Ff {
            ffmpeg: dir.join("libffmpeg.so"),
            ffprobe: dir.join("libffprobe.so"),
            lib_dir: Some(dir),
        };
        if !ff.ffmpeg.exists() {
            return Err(Error::User(
                "This copy of the app has no media engine. Reinstall it.".into(),
            ));
        }
        Ok(ff)
    }
    #[cfg(not(target_os = "android"))]
    {
        let ext = std::env::consts::EXE_SUFFIX;
        let here = std::env::current_exe()
            .ok()
            .and_then(|e| e.parent().map(Path::to_path_buf));
        let pick = |name: &str| {
            here.as_ref()
                .map(|d| d.join(format!("{name}{ext}")))
                .filter(|p| p.exists())
                .unwrap_or_else(|| PathBuf::from(name))
        };
        Ok(Ff {
            ffmpeg: pick("ffmpeg"),
            ffprobe: pick("ffprobe"),
            lib_dir: None,
        })
    }
}

/// Ends FFmpeg when this process ends, however it ends: Windows closes the job's only handle then. Only FFmpeg is in
/// it, so the updater's installer and Explorer windows the app opens stay.
#[cfg(windows)]
fn end_with_us(child: &std::process::Child) {
    use std::os::windows::io::AsRawHandle;
    use std::sync::OnceLock;
    use windows_sys::Win32::System::JobObjects::*;
    static JOB: OnceLock<usize> = OnceLock::new();
    // SAFETY: the job's handle stays open for the life of the process, the struct says its own size, and the child's
    // handle is owned by `child`. When a call fails, FFmpeg runs on as it would without the job.
    unsafe {
        let job = *JOB.get_or_init(|| {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            SetInformationJobObject(
                job,
                JobObjectExtendedLimitInformation,
                std::ptr::from_ref(&info).cast(),
                size_of_val(&info) as u32,
            );
            job as usize
        });
        AssignProcessToJobObject(job as _, child.as_raw_handle());
    }
}

fn command(ff: &Ff, prog: &Path, keep_fds: &[i32]) -> Command {
    let mut c = Command::new(prog);
    c.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if let Some(d) = &ff.lib_dir {
        c.env("LD_LIBRARY_PATH", d);
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        let fds = keep_fds.to_vec();
        // SAFETY: only fcntl between fork and exec, which is async-signal-safe.
        unsafe {
            c.pre_exec(move || {
                // The picked files' descriptors pass to FFmpeg (its fd protocol, see `fd_args`). They share the
                // read position with earlier runs (a probe), so each child starts from the top.
                for &fd in &fds {
                    let flags = libc::fcntl(fd, libc::F_GETFD);
                    if flags >= 0 {
                        libc::fcntl(fd, libc::F_SETFD, flags & !libc::FD_CLOEXEC);
                    }
                    libc::lseek(fd, 0, libc::SEEK_SET);
                }
                Ok(())
            });
        }
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        c.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(unix))]
    let _ = keep_fds;
    c
}

/// The input as the job names it: "fd:N" for a descriptor kept open for the child (see `fd_args`), or a path.
pub fn input_name(fd: Option<i32>, path: &Path) -> String {
    match fd {
        Some(fd) => format!("fd:{fd}"),
        None => path.to_string_lossy().into_owned(),
    }
}

/// "fd:N" becomes FFmpeg's "-fd N … fd:", which reads the descriptor itself. Reopening it as /proc/self/fd/N
/// fails for files in shared storage: Android resolves that to the real path, which the app may not open
/// ("Permission denied"). The number goes before a preceding "-i", as the protocol takes it only as an option.
pub fn fd_args(args: &[String]) -> Vec<String> {
    let mut out: Vec<String> = Vec::with_capacity(args.len() + 4);
    for a in args {
        match a
            .strip_prefix("fd:")
            .filter(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()))
        {
            Some(n) => {
                let at = out.len() - usize::from(out.last().is_some_and(|x| x == "-i"));
                out.splice(at..at, ["-fd".to_string(), n.to_string()]);
                out.push("fd:".into());
            }
            None => out.push(a.clone()),
        }
    }
    out
}

/// `ffprobe` as JSON: format and streams.
pub fn probe(ff: &Ff, input: &str, keep_fds: &[i32]) -> Result<serde_json::Value, Error> {
    let out = command(ff, &ff.ffprobe, keep_fds)
        .args([
            "-v",
            "error",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            "-show_chapters",
        ])
        .args(fd_args(&[input.to_string()]))
        .output()
        .map_err(|e| Error::Engine(format!("ffprobe didn't start: {e}")))?;
    if !out.status.success() {
        let msg = String::from_utf8_lossy(&out.stderr);
        return Err(Error::User(format!(
            "Not a media file this can read. {}",
            last_line(&msg)
        )));
    }
    serde_json::from_slice(&out.stdout).map_err(|e| Error::Engine(e.to_string()))
}

/// Seconds, from a probe.
pub fn duration(p: &serde_json::Value) -> f64 {
    p["format"]["duration"]
        .as_str()
        .and_then(|s| s.parse().ok())
        .unwrap_or(0.0)
}

fn last_line(log: &str) -> String {
    log.lines()
        .rev()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .unwrap_or("")
        .to_string()
}

/// Runs ffmpeg with `args` (inputs and outputs already in them). `tick` gets 0..1 when `duration` is known.
/// Returns FFmpeg's log (the last 64 KB), which some filters report into (loudnorm, volumedetect).
pub fn run(
    ff: &Ff,
    args: &[String],
    keep_fds: &[i32],
    duration: f64,
    cancel: &AtomicBool,
    tick: &dyn Fn(f64),
) -> Result<String, Error> {
    let mut child = command(ff, &ff.ffmpeg, keep_fds)
        .args([
            "-hide_banner",
            "-nostdin",
            "-y",
            "-nostats",
            "-progress",
            "pipe:1",
        ])
        .args(fd_args(args))
        .spawn()
        .map_err(|e| Error::Engine(format!("ffmpeg didn't start: {e}")))?;
    #[cfg(windows)]
    end_with_us(&child);
    let out_us = Arc::new(AtomicU64::new(0));
    let stdout = child.stdout.take().unwrap();
    let seen = out_us.clone();
    let reader = std::thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if let Some(v) = line
                .strip_prefix("out_time_us=")
                .and_then(|v| v.trim().parse::<u64>().ok())
            {
                seen.store(v, Ordering::Relaxed);
            }
        }
    });
    let log = Arc::new(Mutex::new(VecDeque::<u8>::new()));
    let mut stderr = child.stderr.take().unwrap();
    let keep = log.clone();
    let errs = std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        while let Ok(n) = stderr.read(&mut buf) {
            if n == 0 {
                break;
            }
            let mut l = keep.lock().unwrap();
            l.extend(&buf[..n]);
            let over = l.len().saturating_sub(64 * 1024);
            l.drain(..over);
        }
    });
    let status = loop {
        if cancel.load(Ordering::Relaxed) {
            let _ = child.kill();
            let _ = child.wait();
            return Err(Error::Cancelled);
        }
        if let Some(s) = child.try_wait()? {
            break s;
        }
        if duration > 0.0 {
            tick((out_us.load(Ordering::Relaxed) as f64 / 1e6 / duration).clamp(0.0, 1.0));
        }
        std::thread::sleep(Duration::from_millis(100));
    };
    let _ = reader.join();
    let _ = errs.join();
    let log = String::from_utf8_lossy(&log.lock().unwrap().iter().copied().collect::<Vec<_>>())
        .into_owned();
    if !status.success() {
        return Err(Error::User(friendly(&log)));
    }
    Ok(log)
}

/// FFmpeg's last error line, with the common ones said plainly.
fn friendly(log: &str) -> String {
    let l = last_line(log);
    if log.contains("Invalid data found when processing input")
        || log.contains("moov atom not found")
    {
        "The file is damaged or isn't audio or video.".into()
    } else if log.contains("does not contain any stream") || log.contains("matches no streams") {
        "The file has no audio or video of the kind this needs.".into()
    } else if log.contains("No space left") {
        "This device is out of storage.".into()
    } else {
        format!("The media engine stopped: {l}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn descriptors_use_the_fd_protocol() {
        let a: Vec<String> = [
            "-ss", "5", "-i", "fd:158", "-i", "/c/x.png", "-c", "copy", "out.mp4",
        ]
        .map(String::from)
        .to_vec();
        assert_eq!(
            fd_args(&a),
            [
                "-ss", "5", "-fd", "158", "-i", "fd:", "-i", "/c/x.png", "-c", "copy", "out.mp4"
            ]
        );
        assert_eq!(fd_args(&["fd:7".to_string()]), ["-fd", "7", "fd:"]);
        assert_eq!(
            fd_args(&["fd:".to_string(), "fd:x".to_string()]),
            ["fd:", "fd:x"]
        );
    }

    fn have_ffmpeg() -> Option<Ff> {
        let ff = locate().ok()?;
        Command::new(&ff.ffmpeg)
            .arg("-version")
            .output()
            .ok()
            .filter(|o| o.status.success())?;
        Some(ff)
    }

    #[test]
    fn makes_probes_and_cancels() {
        let Some(ff) = have_ffmpeg() else {
            eprintln!("no ffmpeg on PATH: skipped");
            return;
        };
        let dir = std::env::temp_dir().join(format!("utk-media-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        // Three seconds of a square wave as WAV: the shipped builds have no lavfi to make a tone with.
        let tone = dir.join("tone.wav");
        let pcm: Vec<u8> = (0..24000i32)
            .flat_map(|i| (if i / 20 % 2 == 0 { 8000i16 } else { -8000 }).to_le_bytes())
            .collect();
        let mut wav = b"RIFF".to_vec();
        wav.extend((36 + pcm.len() as u32).to_le_bytes());
        wav.extend(b"WAVEfmt \x10\0\0\0\x01\0\x01\0");
        wav.extend(8000u32.to_le_bytes());
        wav.extend(16000u32.to_le_bytes());
        wav.extend(b"\x02\0\x10\0data");
        wav.extend((pcm.len() as u32).to_le_bytes());
        wav.extend(&pcm);
        std::fs::write(&tone, wav).unwrap();
        let tone = tone.to_string_lossy().into_owned();
        let out = dir.join("tone.m4a");
        let no = AtomicBool::new(false);
        let ticks = Mutex::new(Vec::new());
        let args: Vec<String> = ["-i", &tone, "-c:a", "aac", "-b:a", "96k"]
            .iter()
            .map(|s| s.to_string())
            .chain([out.to_string_lossy().into_owned()])
            .collect();
        run(&ff, &args, &[], 3.0, &no, &|t| {
            ticks.lock().unwrap().push(t)
        })
        .unwrap();
        let p = probe(&ff, &out.to_string_lossy(), &[]).unwrap();
        assert!((duration(&p) - 3.0).abs() < 0.1, "{p}");
        assert_eq!(p["streams"][0]["codec_name"], "aac");
        // Bad input: a plain message, not a crash.
        let bad = dir.join("bad.mp4");
        std::fs::write(&bad, b"not a video at all").unwrap();
        let e = run(
            &ff,
            &[
                "-i".into(),
                bad.to_string_lossy().into_owned(),
                dir.join("x.mp3").to_string_lossy().into_owned(),
            ],
            &[],
            0.0,
            &no,
            &|_| {},
        );
        assert!(
            matches!(e, Err(Error::User(ref m)) if m.contains("damaged")),
            "{e:?}"
        );
        assert!(probe(&ff, &bad.to_string_lossy(), &[]).is_err());
        // Cancel stops a long encode at once.
        let stop = AtomicBool::new(true);
        let long: Vec<String> = ["-stream_loop", "200", "-i", &tone, "-c:a", "flac"]
            .iter()
            .map(|s| s.to_string())
            .chain([dir.join("long.flac").to_string_lossy().into_owned()])
            .collect();
        assert!(matches!(
            run(&ff, &long, &[], 600.0, &stop, &|_| {}),
            Err(Error::Cancelled)
        ));
        let _ = std::fs::remove_dir_all(&dir);
    }
}

#[cfg(all(test, windows))]
mod job_tests {
    use std::process::{Command, Stdio};

    const HELPER: &str = "TOOLBENCH_JOB_HELPER";

    /// This test starts itself again as the app; that copy starts a slow program, names it and ends.
    #[test]
    fn a_running_encode_ends_with_the_app() {
        if std::env::var_os(HELPER).is_some() {
            let slow = Command::new("ping")
                .args(["-n", "40", "127.0.0.1"])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .unwrap();
            super::end_with_us(&slow);
            println!("pid={}", slow.id());
            std::process::exit(0);
        }
        let out = Command::new(std::env::current_exe().unwrap())
            .args(["a_running_encode_ends_with_the_app", "--nocapture"])
            .env(HELPER, "1")
            .output()
            .unwrap();
        let text = String::from_utf8_lossy(&out.stdout).into_owned();
        let pid: u32 = text
            .split("pid=")
            .nth(1)
            .and_then(|t| t.split_whitespace().next())
            .and_then(|t| t.parse().ok())
            .unwrap_or_else(|| panic!("no pid in {text}"));
        std::thread::sleep(std::time::Duration::from_secs(1));
        let list = Command::new("tasklist")
            .args(["/FI", &format!("PID eq {pid}"), "/NH"])
            .output()
            .unwrap();
        let list = String::from_utf8_lossy(&list.stdout).to_uppercase();
        assert!(!list.contains("PING"), "still running: {list}");
    }
}
