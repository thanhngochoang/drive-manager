use std::{env, fs, path::PathBuf};

const CLIENT_ID: &str = "GOOGLE_CLIENT_ID";
const CLIENT_SECRET: &str = "GOOGLE_CLIENT_SECRET";

fn main() {
    google_client();
    tauri_build::build();
}

/// Lấy OAuth client cho bản build: biến môi trường trước, rồi đến file client_secret*.json ở gốc dự án.
/// Thông báo không bao giờ kèm nội dung file.
fn google_client() {
    println!("cargo:rerun-if-env-changed={CLIENT_ID}");
    println!("cargo:rerun-if-env-changed={CLIENT_SECRET}");
    if env::var(CLIENT_ID).is_ok_and(|id| !id.trim().is_empty()) {
        return;
    }
    let Some(file) = newest_client_file() else {
        // File chưa tồn tại thì Cargo kiểm tra lại ở mỗi lần build
        println!("cargo:rerun-if-changed=../client_secret.json");
        println!("cargo:warning=Chưa có Google client: đặt {CLIENT_ID} hoặc để client_secret_*.json vào thư mục drive-manager");
        return;
    };
    println!("cargo:rerun-if-changed={}", file.display());
    let json: serde_json::Value =
        fs::read(&file).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default();
    // Client loại "web" không đăng nhập được từ app desktop
    let client = &json["installed"];
    match (client["client_id"].as_str(), client["client_secret"].as_str()) {
        (Some(id), secret) if is_plain(id) && secret.is_none_or(is_plain) => {
            println!("cargo:rustc-env={CLIENT_ID}={id}");
            println!("cargo:rustc-env={CLIENT_SECRET}={}", secret.unwrap_or_default());
        }
        _ if json["web"].is_object() => {
            println!("cargo:warning=File client_secret là loại Web application; hãy tạo client loại Desktop app");
        }
        _ => println!("cargo:warning=File client_secret không đúng định dạng của Google"),
    }
}

fn newest_client_file() -> Option<PathBuf> {
    let files = fs::read_dir("..").ok()?.filter_map(|entry| entry.ok());
    files
        .filter(|entry| {
            let name = entry.file_name().to_string_lossy().into_owned();
            name.starts_with("client_secret") && name.ends_with(".json")
        })
        .max_by_key(|entry| entry.metadata().and_then(|info| info.modified()).ok())
        .map(|entry| entry.path())
}

/// Chặn ký tự xuống dòng, vì nó có thể chèn thêm lệnh cho Cargo.
fn is_plain(text: &str) -> bool {
    !text.trim().is_empty() && text.chars().all(|c| c.is_ascii_graphic())
}
