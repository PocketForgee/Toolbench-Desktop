//! Password Vault storage: one encrypted file holding the entries as JSON.
//!
//! Format: "UTKVLT" | version 1 | Argon2id memory KiB u32 | passes u32 | lanes u8 | salt 16 | nonce 12 | AES-256-GCM
//! ciphertext + tag, with everything before the ciphertext as associated data. The key is derived once per unlock
//! and kept (zeroed on drop) so saving doesn't need the master password again; every save uses a fresh random
//! nonce. Writes go to a temporary file that replaces the vault only once complete, and the previous vault is
//! kept as `.bak`, so a crash mid-save can't lose it.

use std::fs;
use std::path::{Path, PathBuf};

use aes_gcm::Aes256Gcm;
use aes_gcm::aead::{Aead, KeyInit, Payload};
use zeroize::Zeroizing;

use crate::Error;

const MAGIC: &[u8; 6] = b"UTKVLT";
const HEAD: usize = 6 + 1 + 4 + 4 + 1 + 16 + 12;
const MEM: u32 = 64 * 1024;
const PASSES: u32 = 3;
const LANES: u8 = 1;
/// The most the entries may take, as JSON.
pub const MAX: usize = 8 << 20;

/// An unlocked vault: where it lives, and the key and salt to write it again.
pub struct Open {
    path: PathBuf,
    key: Zeroizing<[u8; 32]>,
    salt: [u8; 16],
    params: (u32, u32, u8),
}

fn user<T>(m: &str) -> Result<T, Error> {
    Err(Error::User(m.into()))
}

fn derive(
    password: &str,
    salt: &[u8; 16],
    (mem, passes, lanes): (u32, u32, u8),
) -> Result<Zeroizing<[u8; 32]>, Error> {
    if password.is_empty() {
        return user("Enter the master password.");
    }
    // Guard against a crafted file asking for absurd work.
    if !(8 * 1024..=1024 * 1024).contains(&mem)
        || !(1..=10).contains(&passes)
        || !(1..=8).contains(&lanes)
    {
        return user("This vault file's settings aren't valid.");
    }
    let params = argon2::Params::new(mem, passes, lanes as u32, Some(32))
        .map_err(|e| Error::Engine(e.to_string()))?;
    let mut k = Zeroizing::new([0u8; 32]);
    argon2::Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params)
        .hash_password_into(password.as_bytes(), salt, k.as_mut())
        .map_err(|e| Error::Engine(e.to_string()))?;
    Ok(k)
}

fn random<const N: usize>() -> Result<[u8; N], Error> {
    let mut b = [0u8; N];
    getrandom::fill(&mut b).map_err(|e| Error::Engine(e.to_string()))?;
    Ok(b)
}

/// The file's bytes for `json`, sealed with the open vault's key.
fn seal(v: &Open, json: &[u8]) -> Result<Vec<u8>, Error> {
    let nonce: [u8; 12] = random()?;
    let mut out = Vec::with_capacity(HEAD + json.len() + 16);
    out.extend_from_slice(MAGIC);
    out.push(1);
    out.extend_from_slice(&v.params.0.to_le_bytes());
    out.extend_from_slice(&v.params.1.to_le_bytes());
    out.push(v.params.2);
    out.extend_from_slice(&v.salt);
    out.extend_from_slice(&nonce);
    let cipher =
        Aes256Gcm::new_from_slice(v.key.as_ref()).map_err(|e| Error::Engine(e.to_string()))?;
    let ct = cipher
        .encrypt(
            (&nonce).into(),
            Payload {
                msg: json,
                aad: &out,
            },
        )
        .map_err(|e| Error::Engine(e.to_string()))?;
    out.extend_from_slice(&ct);
    Ok(out)
}

/// Replaces the vault file safely: write a temporary file, keep the old one as .bak, then rename.
fn write(path: &Path, bytes: &[u8]) -> Result<(), Error> {
    let tmp = path.with_extension("tmp");
    {
        use std::io::Write;
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
    }
    if path.exists() {
        fs::copy(path, path.with_extension("bak"))?;
    }
    fs::rename(&tmp, path)?;
    Ok(())
}

pub fn exists(path: &Path) -> bool {
    path.exists()
}

/// Makes a new vault with no entries. Refuses to replace one that exists.
pub fn create(path: &Path, password: &str) -> Result<Open, Error> {
    if path.exists() {
        return user("A vault already exists. Unlock it instead.");
    }
    if password.chars().count() < 8 {
        return user("Use a master password of at least 8 characters; longer is much safer.");
    }
    let salt: [u8; 16] = random()?;
    let params = (MEM, PASSES, LANES);
    let v = Open {
        path: path.to_path_buf(),
        key: derive(password, &salt, params)?,
        salt,
        params,
    };
    write(path, &seal(&v, b"[]")?)?;
    Ok(v)
}

/// Opens the vault: the entries JSON and the open vault for saving. A wrong password and a damaged file look
/// the same, by design: the tag check can't tell them apart.
pub fn unlock(path: &Path, password: &str) -> Result<(Open, Zeroizing<String>), Error> {
    let b = fs::read(path).map_err(|_| Error::User("There's no vault yet.".into()))?;
    if b.len() < HEAD + 16 || &b[..6] != MAGIC || b[6] != 1 {
        return user("This isn't a vault file this app can open.");
    }
    let le = |i: usize| u32::from_le_bytes([b[i], b[i + 1], b[i + 2], b[i + 3]]);
    let params = (le(7), le(11), b[15]);
    let salt: [u8; 16] = b[16..32].try_into().expect("16 bytes");
    let nonce: [u8; 12] = b[32..44].try_into().expect("12 bytes");
    let key = derive(password, &salt, params)?;
    let cipher =
        Aes256Gcm::new_from_slice(key.as_ref()).map_err(|e| Error::Engine(e.to_string()))?;
    let plain = Zeroizing::new(
        cipher
            .decrypt(
                (&nonce).into(),
                Payload {
                    msg: &b[HEAD..],
                    aad: &b[..HEAD],
                },
            )
            .map_err(|_| Error::User("Wrong master password.".into()))?,
    );
    let json = Zeroizing::new(
        String::from_utf8(plain.to_vec())
            .map_err(|_| Error::User("The vault is damaged.".into()))?,
    );
    Ok((
        Open {
            path: path.to_path_buf(),
            key,
            salt,
            params,
        },
        json,
    ))
}

impl Open {
    /// Writes the entries (a JSON array) with a fresh nonce.
    pub fn save(&self, json: &str) -> Result<(), Error> {
        if json.len() > MAX {
            return user("The vault is over 8 MB. Remove some entries or notes.");
        }
        if !json.trim_start().starts_with('[') {
            return Err(Error::Engine("vault entries must be a JSON array".into()));
        }
        write(&self.path, &seal(self, json.as_bytes())?)
    }

    /// A new master password: a new salt and key, and the vault written again with them.
    pub fn change(&mut self, json: &str, password: &str) -> Result<(), Error> {
        if password.chars().count() < 8 {
            return user("Use a master password of at least 8 characters.");
        }
        let salt: [u8; 16] = random()?;
        let params = (MEM, PASSES, LANES);
        let next = Open {
            path: self.path.clone(),
            key: derive(password, &salt, params)?,
            salt,
            params,
        };
        next.save(json)?;
        *self = next;
        Ok(())
    }

    /// The vault file as it is on disk (still encrypted), for an export.
    pub fn sealed(&self) -> Result<Vec<u8>, Error> {
        Ok(fs::read(&self.path)?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dir() -> PathBuf {
        let d = std::env::temp_dir().join(format!(
            "utk-vault-{}",
            random::<6>()
                .unwrap()
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect::<String>()
        ));
        fs::create_dir_all(&d).unwrap();
        d.join("vault.utkvault")
    }

    #[test]
    fn create_save_unlock_change_and_refuse() {
        let p = dir();
        let v = create(&p, "correct horse").unwrap();
        assert!(create(&p, "another one").is_err(), "never replaces a vault");
        let entries = r#"[{"title":"Mail","user":"asha","pass":"s3cret!"}]"#;
        v.save(entries).unwrap();
        let raw = fs::read(&p).unwrap();
        assert!(
            !String::from_utf8_lossy(&raw).contains("s3cret"),
            "nothing in clear"
        );
        assert!(
            p.with_extension("bak").exists(),
            "the previous version is kept"
        );
        let (mut v2, json) = unlock(&p, "correct horse").unwrap();
        assert_eq!(json.as_str(), entries);
        assert!(matches!(unlock(&p, "wrong horse"), Err(Error::User(m)) if m.contains("Wrong")));
        // Any flipped byte fails the tag.
        let mut bad = raw.clone();
        let last = bad.len() - 1;
        bad[last] ^= 1;
        fs::write(&p, &bad).unwrap();
        assert!(unlock(&p, "correct horse").is_err());
        fs::write(&p, &raw).unwrap();
        v2.change(entries, "new password!").unwrap();
        assert!(unlock(&p, "correct horse").is_err());
        assert_eq!(unlock(&p, "new password!").unwrap().1.as_str(), entries);
        assert!(create(&dir(), "short").is_err());
        assert!(v2.save("{}").is_err());
        let _ = fs::remove_dir_all(p.parent().unwrap());
    }
}
