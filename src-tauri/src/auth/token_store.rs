//! Refresh token được mã hoá trong file; khoá nằm riêng trong kho bảo mật của hệ điều hành.
use std::{
    fs, io,
    path::{Path, PathBuf},
    sync::Mutex,
};

use super::crypto::{self, KEY_LEN};
use crate::error::{AppError, ErrorCode, Result};

const TOKEN_CONTEXT: &[u8] = b"drive-manager/refresh-token/v1";

/// Dữ liệu riêng tư đi kèm phiên đăng nhập, cùng khoá và cùng bị xoá khi đăng xuất.
struct Extra {
    file: &'static str,
    context: &'static [u8],
}

const SCAN: Extra = Extra { file: "scan.enc", context: b"drive-manager/scan/v1" };
const LOG: Extra = Extra { file: "log.enc", context: b"drive-manager/log/v1" };

pub trait KeyVault: Send + Sync {
    fn load(&self) -> Result<Option<[u8; KEY_LEN]>>;
    fn save(&self, key: &[u8; KEY_LEN]) -> Result<()>;
    fn delete(&self) -> Result<()>;
}

/// Keychain trên macOS, Credential Manager trên Windows.
pub struct OsVault;

impl OsVault {
    fn entry() -> Result<keyring::Entry> {
        keyring::Entry::new("com.drivemanager.desktop", "token-encryption-key").map_err(storage_error)
    }
}

impl KeyVault for OsVault {
    fn load(&self) -> Result<Option<[u8; KEY_LEN]>> {
        match Self::entry()?.get_secret() {
            Ok(bytes) => Ok(bytes.try_into().ok()),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(error) => Err(storage_error(error)),
        }
    }

    fn save(&self, key: &[u8; KEY_LEN]) -> Result<()> {
        Self::entry()?.set_secret(key).map_err(storage_error)
    }

    fn delete(&self) -> Result<()> {
        match Self::entry()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(error) => Err(storage_error(error)),
        }
    }
}

pub struct TokenStore {
    path: PathBuf,
    vault: Box<dyn KeyVault>,
    /// Giữ lại để không phải hỏi kho bảo mật nhiều lần
    key: Mutex<Option<[u8; KEY_LEN]>>,
    /// Bản debug: lưu nhật ký và kết quả quét dạng đọc được. Token luôn được mã hoá.
    readable: bool,
}

impl TokenStore {
    pub fn new(path: PathBuf, vault: Box<dyn KeyVault>) -> Self {
        Self { path, vault, key: Mutex::default(), readable: false }
    }

    pub fn readable_extras(self, readable: bool) -> Self {
        Self { readable, ..self }
    }

    /// Trả None nếu chưa đăng nhập hoặc dữ liệu hỏng, khi đó cần đăng nhập lại.
    pub fn load(&self) -> Result<Option<String>> {
        let Some(data) = read(&self.path)? else { return Ok(None) };
        let Some(key) = self.key()? else { return Ok(None) };
        Ok(crypto::decrypt(&key, TOKEN_CONTEXT, &data).ok().and_then(|plain| String::from_utf8(plain).ok()))
    }

    pub fn save(&self, token: &str) -> Result<()> {
        // Khoá mới cho mỗi lần đăng nhập, nên file cũ không còn giải mã được.
        let key: [u8; KEY_LEN] = rand::random();
        let data = crypto::encrypt(&key, TOKEN_CONTEXT, token.as_bytes())
            .map_err(|_| AppError::new(ErrorCode::SecureStorage, "không mã hoá được phiên"))?;
        self.vault.save(&key)?;
        *self.key.lock().expect("key lock") = Some(key);
        self.remove_extras()?;
        write_private(&self.path, &data)
    }

    /// Kết quả quét đã lưu. None nếu chưa có, hỏng, hoặc thuộc lần đăng nhập khác.
    pub fn load_scan(&self) -> Result<Option<Vec<u8>>> {
        self.load_extra(&SCAN)
    }

    pub fn save_scan(&self, scan: &[u8]) -> Result<()> {
        self.save_extra(&SCAN, scan)
    }

    pub fn load_log(&self) -> Result<Option<Vec<u8>>> {
        self.load_extra(&LOG)
    }

    pub fn save_log(&self, log: &[u8]) -> Result<()> {
        self.save_extra(&LOG, log)
    }

    fn load_extra(&self, extra: &Extra) -> Result<Option<Vec<u8>>> {
        let (sealed, plain) = self.extra_paths(extra);
        if !self.readable {
            // Bản debug có thể đã để lại dữ liệu chưa mã hoá
            remove(&plain)?;
        }
        let Some(key) = self.key()? else { return Ok(None) };
        if let Some(data) = read(&plain)? {
            return Ok(Some(data));
        }
        Ok(read(&sealed)?.and_then(|data| crypto::decrypt(&key, extra.context, &data).ok()))
    }

    fn save_extra(&self, extra: &Extra, data: &[u8]) -> Result<()> {
        let Some(key) = self.key()? else { return Ok(()) };
        let (sealed, plain) = self.extra_paths(extra);
        if self.readable {
            write_private(&plain, data)?;
            return remove(&sealed);
        }
        let data = crypto::encrypt(&key, extra.context, data)
            .map_err(|_| AppError::new(ErrorCode::SecureStorage, "không mã hoá được dữ liệu"))?;
        write_private(&sealed, &data)?;
        remove(&plain)
    }

    fn remove_extras(&self) -> Result<()> {
        let paths = [SCAN, LOG].iter().flat_map(|extra| <[PathBuf; 2]>::from(self.extra_paths(extra))).collect::<Vec<_>>();
        // Xoá hết rồi mới báo lỗi, để một file lỗi không giữ lại các file khác
        let removed: Vec<_> = paths.iter().map(|path| remove(path)).collect();
        removed.into_iter().collect()
    }

    /// (file mã hoá, file đọc được)
    fn extra_paths(&self, extra: &Extra) -> (PathBuf, PathBuf) {
        let sealed = self.path.with_file_name(extra.file);
        let plain = sealed.with_extension("json");
        (sealed, plain)
    }

    fn key(&self) -> Result<Option<[u8; KEY_LEN]>> {
        let mut key = self.key.lock().expect("key lock");
        if key.is_none() {
            *key = self.vault.load()?;
        }
        Ok(*key)
    }

    pub fn clear(&self) -> Result<()> {
        let removed = [remove(&self.path), self.remove_extras()].into_iter().collect();
        *self.key.lock().expect("key lock") = None;
        self.vault.delete()?;
        removed
    }
}

fn read(path: &Path) -> Result<Option<Vec<u8>>> {
    match fs::read(path) {
        Ok(data) => Ok(Some(data)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(storage_error(error)),
    }
}

fn remove(path: &Path) -> Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(storage_error(error)),
        _ => Ok(()),
    }
}

/// Ghi ra file tạm rồi đổi tên, để mất điện giữa chừng không làm hỏng bản cũ.
fn write_private(path: &Path, data: &[u8]) -> Result<()> {
    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder).map_err(storage_error)?;
    }
    let temporary = path.with_extension("tmp");
    fs::write(&temporary, data).map_err(storage_error)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&temporary, fs::Permissions::from_mode(0o600)).map_err(storage_error)?;
    }
    fs::rename(&temporary, path).map_err(storage_error)
}

fn storage_error(error: impl std::fmt::Display) -> AppError {
    AppError::new(ErrorCode::SecureStorage, error.to_string())
}

#[cfg(test)]
pub mod testing {
    use std::sync::Mutex;

    use super::*;

    #[derive(Default)]
    pub struct MemoryVault(Mutex<Option<[u8; KEY_LEN]>>);

    impl KeyVault for MemoryVault {
        fn load(&self) -> Result<Option<[u8; KEY_LEN]>> {
            Ok(*self.0.lock().unwrap())
        }
        fn save(&self, key: &[u8; KEY_LEN]) -> Result<()> {
            *self.0.lock().unwrap() = Some(*key);
            Ok(())
        }
        fn delete(&self) -> Result<()> {
            *self.0.lock().unwrap() = None;
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{testing::MemoryVault, *};

    #[test]
    fn saves_encrypted_loads_and_clears() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nested/session.enc");
        let store = TokenStore::new(path.clone(), Box::new(MemoryVault::default()));
        assert_eq!(store.load().unwrap(), None);

        store.save("1//secret-refresh-token").unwrap();
        let raw = fs::read(&path).unwrap();
        assert!(!raw.windows(6).any(|w| w == b"secret"));
        assert_eq!(store.load().unwrap().as_deref(), Some("1//secret-refresh-token"));

        store.clear().unwrap();
        assert_eq!(store.load().unwrap(), None);
        store.clear().unwrap();
    }

    #[test]
    fn scan_is_encrypted_and_never_outlives_the_sign_in() {
        let dir = tempfile::tempdir().unwrap();
        let store = TokenStore::new(dir.path().join("session.enc"), Box::new(MemoryVault::default()));
        store.save_scan(b"file names").unwrap();
        assert_eq!(store.load_scan().unwrap(), None);

        store.save("token").unwrap();
        store.save_scan(b"file names").unwrap();
        assert_eq!(store.load_scan().unwrap().as_deref(), Some(b"file names".as_slice()));
        assert!(!fs::read(dir.path().join("scan.enc")).unwrap().windows(5).any(|w| w == b"names"));
        store.save("other account").unwrap();
        assert_eq!(store.load_scan().unwrap(), None);

        store.save_scan(b"file names").unwrap();
        store.clear().unwrap();
        assert!(!dir.path().join("scan.enc").exists());
    }

    #[test]
    fn debug_data_is_readable_but_never_survives_a_release_build() {
        let dir = tempfile::tempdir().unwrap();
        let open = |readable| TokenStore::new(dir.path().join("session.enc"), Box::new(MemoryVault::default())).readable_extras(readable);
        let (debug, plain) = (open(true), dir.path().join("log.json"));
        debug.save("secret-token").unwrap();
        debug.save_log(b"names").unwrap();
        assert_eq!(fs::read(&plain).unwrap(), b"names");
        assert_eq!(debug.load_log().unwrap().as_deref(), Some(b"names".as_slice()));
        assert!(!fs::read(dir.path().join("session.enc")).unwrap().windows(6).any(|w| w == b"secret"));

        let release = open(false);
        assert_eq!(release.load_log().unwrap(), None);
        assert!(!plain.exists());

        debug.save_log(b"names").unwrap();
        debug.clear().unwrap();
        assert!(!plain.exists());
    }

    #[test]
    fn corrupted_file_means_signed_out() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("session.enc");
        let store = TokenStore::new(path.clone(), Box::new(MemoryVault::default()));
        store.save("token").unwrap();
        fs::write(&path, b"garbage garbage garbage").unwrap();
        assert_eq!(store.load().unwrap(), None);
    }
}
