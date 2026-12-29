// Text to Speech: Android's own engine through the plugin (its web view has no speechSynthesis);
// the system voices through speechSynthesis on Windows and in a browser.
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { PLATFORM } from "../core/catalog";
import { saveFiles } from "../core/files";
import { inTauri } from "../core/ipc";
import { ActionBar } from "../shell/frame";
import { isAndroid } from "../tools/_lib/online";
import { About, errorText, type AnyDef } from "../templates/common";
import { toast } from "../ui/feedback";
import { Button, Section, Slider, Select } from "../ui/kit";

type Voice = { name: string; lang: string; label: string; online?: boolean; default?: boolean };
const MAX = 3900; // Android's TextToSpeech limit is 4000 characters per utterance.

async function voices(): Promise<Voice[]> {
  if (isAndroid()) return (await invoke<{ voices: Voice[] }>("plugin:toolkit|tts_voices")).voices;
  const s = globalThis.speechSynthesis;
  if (!s) return [];
  let list = s.getVoices();
  if (!list.length) {
    await new Promise((r) => {
      s.addEventListener("voiceschanged", r, { once: true });
      setTimeout(r, 1500);
    });
    list = s.getVoices();
  }
  return list.map((v) => ({ name: v.name, lang: v.lang, label: v.name, online: !v.localService, default: v.default }));
}

export default function TextToSpeech({ def }: { def: AnyDef }) {
  const [text, setText] = useState("");
  const [list, setList] = useState<Voice[] | null>(null);
  const [voice, setVoice] = useState("");
  const [rate, setRate] = useState(100);
  const [pitch, setPitch] = useState(100);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const android = isAndroid();

  useEffect(() => {
    let live = true;
    voices().then(
      (v) => {
        if (!live) return;
        setList(v);
        setVoice((v.find((x) => x.default) ?? v.find((x) => x.lang.startsWith("en")) ?? v[0])?.name ?? "");
      },
      (e: unknown) => live && (setList([]), toast("No voices", errorText(e))),
    );
    return () => {
      live = false;
      if (isAndroid()) void invoke("plugin:toolkit|tts_stop").catch(() => {});
      else globalThis.speechSynthesis?.cancel();
    };
  }, []);

  const args = () => ({ text: text.slice(0, MAX), voice: voice || null, rate: rate / 100, pitch: pitch / 100 });

  const speak = async () => {
    setSpeaking(true);
    try {
      if (android) await invoke("plugin:toolkit|tts_speak", args());
      else
        await new Promise<void>((done, fail) => {
          const u = new SpeechSynthesisUtterance(text.slice(0, MAX));
          const v = speechSynthesis.getVoices().find((x) => x.name === voice);
          if (v) u.voice = v;
          u.rate = rate / 100;
          u.pitch = pitch / 100;
          u.onend = () => done();
          u.onerror = (e) => (e.error === "canceled" || e.error === "interrupted" ? done() : fail(new Error(e.error)));
          speechSynthesis.cancel();
          speechSynthesis.speak(u);
        });
    } catch (e) {
      toast("Couldn't speak", errorText(e));
    } finally {
      setSpeaking(false);
    }
  };

  const stop = () => {
    if (android) void invoke("plugin:toolkit|tts_stop");
    else speechSynthesis.cancel();
    setSpeaking(false);
  };

  const save = async () => {
    setBusy(true);
    try {
      const { path } = await invoke<{ path: string }>("plugin:toolkit|tts_save", args());
      await saveFiles([{ path, name: "speech.wav", mime: "audio/wav" }]);
    } catch (e) {
      toast("Couldn't save", errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <main className="main screen">
        <About def={def} />
        <textarea
          className="field"
          aria-label="Text to read aloud"
          placeholder="Type or paste text"
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {text.length > MAX && (
          <p className="err-inline" role="status">
            Only the first {MAX.toLocaleString()} characters are read.
          </p>
        )}
        <div className="ws-side">
          <Section title="Voice">
            {list === null ? (
              <p style={{ color: "var(--ink2)" }}>Finding voices…</p>
            ) : list.length ? (
              <Select<string>
                label="Voice"
                value={voice}
                options={list.map((v): [string, string] => [
                  v.name,
                  `${v.label}, ${v.lang}${v.online ? ", needs internet" : ""}`,
                ])}
                onChange={setVoice}
              />
            ) : (
              <p className="err-inline" role="alert">
                {PLATFORM === "windows"
                  ? "No voices on this PC. Add one in Windows Settings under Time & language, Speech."
                  : "No voices on this device. On Android, install Speech Services by Google."}
              </p>
            )}
            <Slider
              label="Speed"
              value={rate}
              min={50}
              max={200}
              step={5}
              onChange={setRate}
              format={(v) => `${v / 100}×`}
            />
            <Slider
              label="Pitch"
              value={pitch}
              min={50}
              max={200}
              step={5}
              onChange={setPitch}
              format={(v) => `${v / 100}×`}
            />
          </Section>
        </div>
      </main>
      <ActionBar>
        {inTauri() && (
          <Button icon="save" disabled={!text.trim() || busy} onClick={save}>
            Save WAV
          </Button>
        )}
        {speaking ? (
          <Button variant="primary" grow onClick={stop}>
            Stop
          </Button>
        ) : (
          <Button variant="primary" grow disabled={!text.trim() || !list?.length} onClick={speak}>
            Speak
          </Button>
        )}
      </ActionBar>
    </>
  );
}
