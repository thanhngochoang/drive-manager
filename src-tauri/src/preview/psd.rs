//! Đọc ảnh ghép sẵn (merged composite) của PSD/PSB. Ảnh này nằm cuối file, nên chỉ cần tải vài đoạn
//! thay vì cả file có hàng trăm MB layer. Theo "Adobe Photoshop File Formats Specification".
use std::future::Future;

use crate::error::{AppError, ErrorCode, Result};

const MAX_SIDE: usize = 1600;
const HEAD: u64 = 64 << 10;
const MAX_RESOURCES: u64 = 16 << 20;
const MAX_COMPOSITE: u64 = 150 << 20;
const JPEG_QUALITY: u8 = 88;

/// Nơi đọc từng đoạn của file.
pub trait Source {
    fn read(&self, start: u64, len: u64) -> impl Future<Output = Result<Vec<u8>>> + Send;
}

#[derive(Debug, PartialEq)]
pub enum Picture {
    Composite(Vec<u8>),
    /// Ảnh thu nhỏ Photoshop lưu kèm, thường rộng 160 px
    Thumbnail(Vec<u8>),
}

/// JPEG của file; None nếu file không có ảnh ghép sẵn mà ta đọc được.
pub async fn load(source: &(impl Source + Sync), size: u64) -> Result<Option<Picture>> {
    let head = source.read(0, HEAD.min(size)).await?;
    let header = Header::parse(&head)?;
    let palette_len = u64::from(be32(&head, 26)?);
    let palette = head.get(30..30 + 768).filter(|_| palette_len >= 768).map(<[u8]>::to_vec);

    let resources_at = 30 + palette_len;
    let len = read_at(source, &head, resources_at, 4).await?;
    let resources_len = u64::from(be32(&len, 0)?);
    let resources = if resources_len <= MAX_RESOURCES {
        read_at(source, &head, resources_at + 4, resources_len).await?
    } else {
        Vec::new()
    };
    let resources = Resources::parse(&resources);
    let thumbnail = resources.thumbnail.map(|jpeg| Picture::Thumbnail(jpeg.to_vec()));
    if !resources.has_composite {
        return Ok(thumbnail);
    }

    let layers_at = resources_at + 4 + resources_len;
    let width = if header.psb { 8 } else { 4 };
    let layers_len = be(&read_at(source, &head, layers_at, width).await?);
    let composite_at = layers_at
        .checked_add(width)
        .and_then(|at| at.checked_add(layers_len))
        .filter(|at| *at < size)
        .ok_or_else(broken)?;
    match composite(source, header, palette, composite_at).await? {
        Some(jpeg) => Ok(Some(Picture::Composite(jpeg))),
        None => Ok(thumbnail),
    }
}

async fn composite(
    source: &(impl Source + Sync),
    header: Header,
    palette: Option<Vec<u8>>,
    at: u64,
) -> Result<Option<Vec<u8>>> {
    let Some(planes) = header.color_channels() else { return Ok(None) };
    if header.mode == INDEXED && palette.is_none() {
        return Ok(None);
    }
    let rows = header.height as u64 * planes as u64;
    let compression = be(&source.read(at, 2).await?);
    let (start, lengths) = match compression {
        0 => (at + 2, vec![header.row_bytes(); rows as usize]),
        1 => {
            // Bảng độ dài từng hàng của mọi kênh đứng trước dữ liệu; kênh màu luôn đứng đầu.
            let entry = if header.psb { 4 } else { 2 };
            let table = source.read(at + 2, rows * entry).await?;
            if table.len() as u64 != rows * entry {
                return Err(broken());
            }
            let lengths = table.chunks_exact(entry as usize).map(|n| be(n) as usize).collect();
            (at + 2 + header.height as u64 * header.channels as u64 * entry, lengths)
        }
        _ => return Ok(None),
    };
    let total: u64 = lengths.iter().map(|n| *n as u64).sum();
    if total == 0 || total > MAX_COMPOSITE {
        return Ok(None);
    }
    let data = source.read(start, total).await?;
    tokio::task::spawn_blocking(move || render(&header, &lengths, &data, compression == 1, palette.as_deref()).map(Some))
        .await
        .map_err(|_| broken())?
}

const GRAYSCALE: u16 = 1;
const INDEXED: u16 = 2;
const RGB: u16 = 3;
const CMYK: u16 = 4;
const DUOTONE: u16 = 8;

#[derive(Debug, Clone, Copy)]
struct Header {
    psb: bool,
    channels: usize,
    width: usize,
    height: usize,
    depth: usize,
    mode: u16,
}

impl Header {
    fn parse(bytes: &[u8]) -> Result<Self> {
        let bytes = bytes.get(..26).filter(|b| b.starts_with(b"8BPS")).ok_or_else(broken)?;
        let number = |at: usize, len: usize| be(&bytes[at..at + len]) as usize;
        let version = number(4, 2);
        let header = Self {
            psb: version == 2,
            channels: number(12, 2),
            height: number(14, 4),
            width: number(18, 4),
            depth: number(22, 2),
            mode: number(24, 2) as u16,
        };
        let side = 1..=300_000;
        let valid = matches!(version, 1 | 2)
            && (1..=56).contains(&header.channels)
            && side.contains(&header.width)
            && side.contains(&header.height);
        valid.then_some(header).ok_or_else(broken)
    }

    /// Số kênh màu cần đọc; None nếu hệ màu hoặc độ sâu không được hỗ trợ.
    fn color_channels(&self) -> Option<usize> {
        let count = match self.mode {
            GRAYSCALE | INDEXED | DUOTONE => 1,
            RGB => 3,
            CMYK => 4,
            _ => return None,
        };
        (matches!(self.depth, 8 | 16 | 32) && self.channels >= count).then_some(count)
    }

    fn row_bytes(&self) -> usize {
        self.width * self.depth / 8
    }
}

/// Giải nén từng hàng rồi lấy trung bình theo ô vuông, nên không cần giữ ảnh đầy đủ trong bộ nhớ.
fn render(header: &Header, lengths: &[usize], data: &[u8], rle: bool, palette: Option<&[u8]>) -> Result<Vec<u8>> {
    let scale = header.width.max(header.height).div_ceil(MAX_SIDE);
    let (width, height) = (header.width.div_ceil(scale), header.height.div_ceil(scale));
    let palette = palette.filter(|_| header.mode == INDEXED);
    let planes = if palette.is_some() { 3 } else { lengths.len() / header.height };
    let mut sums = vec![0u32; width * height * planes];
    let mut row = vec![0u8; header.row_bytes()];
    let mut at = 0;
    for (index, len) in lengths.iter().enumerate() {
        let packed = data.get(at..at + len).ok_or_else(broken)?;
        at += len;
        if rle { unpack(packed, &mut row) } else { row.copy_from_slice(packed) }
        let (channel, y) = (index / header.height, index % header.height / scale);
        for x in 0..header.width {
            let value = sample(&row, x, header.depth);
            let cell = (y * width + x / scale) * planes;
            match palette {
                Some(colors) => (0..3).for_each(|c| sums[cell + c] += u32::from(colors[c * 256 + value as usize])),
                None => sums[cell + channel] += u32::from(value),
            }
        }
    }

    let mut pixels = Vec::with_capacity(width * height * 3);
    for (cell, sums) in sums.chunks_exact(planes).enumerate() {
        let across = scale.min(header.width - cell % width * scale);
        let down = scale.min(header.height - cell / width * scale);
        let value = |plane: usize| sums[plane] / (across * down) as u32;
        // PSD lưu CMYK đảo ngược: 255 là không có mực
        pixels.extend((0..3).map(|c| match planes {
            1 => value(0) as u8,
            4 => (value(c) * value(3) / 255) as u8,
            _ => value(c) as u8,
        }));
    }
    let mut jpeg = Vec::new();
    jpeg_encoder::Encoder::new(&mut jpeg, JPEG_QUALITY)
        .encode(&pixels, width as u16, height as u16, jpeg_encoder::ColorType::Rgb)
        .map_err(|_| broken())?;
    Ok(jpeg)
}

fn sample(row: &[u8], x: usize, depth: usize) -> u8 {
    match depth {
        16 => row[x * 2],
        32 => {
            let linear = f32::from_be_bytes([row[x * 4], row[x * 4 + 1], row[x * 4 + 2], row[x * 4 + 3]]);
            (linear.clamp(0.0, 1.0).powf(1.0 / 2.2) * 255.0).round() as u8
        }
        _ => row[x],
    }
}

/// PackBits. Dữ liệu hỏng chỉ làm sai hàng đó, không ghi ra ngoài `row`.
fn unpack(mut packed: &[u8], row: &mut [u8]) {
    let mut at = 0;
    while let [control, rest @ ..] = packed {
        let control = *control as i8;
        let run = usize::from(control.unsigned_abs()) + 1;
        let room = row.len() - at;
        if control >= 0 {
            let run = run.min(rest.len());
            let copied = run.min(room);
            row[at..at + copied].copy_from_slice(&rest[..copied]);
            at += copied;
            packed = &rest[run..];
        } else if control == i8::MIN {
            packed = rest;
        } else {
            let [value, rest @ ..] = rest else { break };
            let run = run.min(room);
            row[at..at + run].fill(*value);
            at += run;
            packed = rest;
        }
    }
    row[at..].fill(0);
}

struct Resources<'a> {
    thumbnail: Option<&'a [u8]>,
    /// false khi Photoshop lưu mà không bật "Maximize Compatibility"
    has_composite: bool,
}

impl<'a> Resources<'a> {
    fn parse(mut bytes: &'a [u8]) -> Self {
        const THUMBNAIL: u64 = 1036;
        const VERSION_INFO: u64 = 1057;
        let mut found = Self { thumbnail: None, has_composite: true };
        while bytes.len() >= 12 && matches!(&bytes[..4], b"8BIM" | b"MeSa" | b"8B64") {
            let id = be(&bytes[4..6]);
            // Tên kiểu Pascal, tính cả byte độ dài thì phải chẵn
            let size_at = 6 + (usize::from(bytes[6]) + 1).next_multiple_of(2);
            let Some(size) = bytes.get(size_at..size_at + 4).map(|n| be(n) as usize) else { break };
            let Some(data) = bytes.get(size_at + 4..).and_then(|rest| rest.get(..size)) else { break };
            match id {
                // 28 byte thông tin rồi đến JPEG
                THUMBNAIL if data.get(..4) == Some(&[0, 0, 0, 1]) => found.thumbnail = data.get(28..),
                VERSION_INFO => found.has_composite = data.get(4) != Some(&0),
                _ => {}
            }
            bytes = bytes.get(size_at + 4 + size.next_multiple_of(2)..).unwrap_or_default();
        }
        found
    }
}

/// Lấy từ phần đầu đã tải nếu có, nếu không thì tải thêm.
async fn read_at(source: &(impl Source + Sync), head: &[u8], start: u64, len: u64) -> Result<Vec<u8>> {
    if len == 0 {
        return Ok(Vec::new());
    }
    let bytes = match head.get(start as usize..(start + len) as usize) {
        Some(bytes) => bytes.to_vec(),
        None => source.read(start, len).await?,
    };
    if bytes.len() as u64 == len { Ok(bytes) } else { Err(broken()) }
}

fn be(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0, |value, byte| value << 8 | u64::from(*byte))
}

fn be32(bytes: &[u8], at: usize) -> Result<u32> {
    bytes.get(at..at + 4).map(|n| be(n) as u32).ok_or_else(broken)
}

fn broken() -> AppError {
    AppError::new(ErrorCode::Unknown, "file PSD hỏng hoặc không đúng định dạng")
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicU64, Ordering};

    use super::*;

    struct Bytes(Vec<u8>, AtomicU64);

    impl Source for Bytes {
        async fn read(&self, start: u64, len: u64) -> Result<Vec<u8>> {
            let from = (start as usize).min(self.0.len());
            let to = (start + len).min(self.0.len() as u64) as usize;
            self.1.fetch_add((to - from) as u64, Ordering::Relaxed);
            Ok(self.0[from..to].to_vec())
        }
    }

    struct Sample {
        psb: bool,
        mode: u16,
        depth: u16,
        size: (u32, u32),
        channels: Vec<u8>,
        resources: Vec<u8>,
        layers: usize,
        rle: bool,
    }

    /// Mỗi kênh một giá trị đồng nhất, đủ để kiểm tra màu và vị trí đọc.
    fn sample(mode: u16, channels: &[u8]) -> Sample {
        Sample { psb: false, mode, depth: 8, size: (40, 20), channels: channels.into(), resources: vec![], layers: 0, rle: true }
    }

    impl Sample {
        fn bytes(&self) -> Bytes {
            let (width, height) = self.size;
            let mut out = b"8BPS".to_vec();
            out.extend(if self.psb { [0, 2] } else { [0, 1] });
            out.extend([0; 6]);
            out.extend((self.channels.len() as u16).to_be_bytes());
            out.extend(height.to_be_bytes());
            out.extend(width.to_be_bytes());
            out.extend(self.depth.to_be_bytes());
            out.extend(self.mode.to_be_bytes());
            if self.mode == INDEXED {
                out.extend(768u32.to_be_bytes());
                (0..768u32).for_each(|i| out.push(if i / 256 == 0 { 200 } else { 10 }));
            } else {
                out.extend([0; 4]);
            }
            out.extend((self.resources.len() as u32).to_be_bytes());
            out.extend(&self.resources);
            if self.psb { out.extend((self.layers as u64).to_be_bytes()) } else { out.extend((self.layers as u32).to_be_bytes()) }
            out.extend(vec![7; self.layers]);
            out.extend(if self.rle { [0, 1] } else { [0, 0] });
            let row_len = (width * u32::from(self.depth) / 8) as usize;
            let packed = |value: u8| {
                let mut row = Vec::new();
                let mut left = row_len;
                while left > 0 {
                    let run = left.min(128);
                    if run == 1 { row.extend([0, value]) } else { row.extend([(1 - run as i32) as u8, value]) }
                    left -= run;
                }
                row
            };
            if self.rle {
                for value in &self.channels {
                    for _ in 0..height {
                        let len = packed(*value).len();
                        if self.psb { out.extend((len as u32).to_be_bytes()) } else { out.extend((len as u16).to_be_bytes()) }
                    }
                }
            }
            for value in &self.channels {
                for _ in 0..height {
                    out.extend(if self.rle { packed(*value) } else { vec![*value; row_len] });
                }
            }
            Bytes(out, AtomicU64::new(0))
        }
    }

    async fn open(source: &Bytes) -> Result<Option<Picture>> {
        load(source, source.0.len() as u64).await
    }

    /// Kích thước và màu giữa ảnh.
    async fn color(sample: Sample) -> ((u16, u16), [u8; 3]) {
        let Some(Picture::Composite(jpeg)) = open(&sample.bytes()).await.unwrap() else { panic!("không có ảnh ghép") };
        let mut decoder = jpeg_decoder::Decoder::new(jpeg.as_slice());
        let pixels = decoder.decode().unwrap();
        let info = decoder.info().unwrap();
        let middle = pixels.len() / 6 * 3;
        ((info.width, info.height), pixels[middle..middle + 3].try_into().unwrap())
    }

    fn close(actual: [u8; 3], expected: [u8; 3]) {
        assert!(actual.iter().zip(expected).all(|(a, e)| a.abs_diff(e) <= 3), "{actual:?} != {expected:?}");
    }

    #[tokio::test]
    async fn reads_every_supported_color_mode() {
        close(color(sample(RGB, &[200, 100, 50])).await.1, [200, 100, 50]);
        close(color(sample(GRAYSCALE, &[90])).await.1, [90, 90, 90]);
        close(color(sample(CMYK, &[255, 128, 0, 255])).await.1, [255, 128, 0]);
        close(color(sample(INDEXED, &[5])).await.1, [200, 10, 10]);
        close(color(Sample { depth: 16, ..sample(RGB, &[200, 100, 50]) }).await.1, [200, 100, 50]);
        close(color(Sample { rle: false, ..sample(RGB, &[200, 100, 50]) }).await.1, [200, 100, 50]);
        // Kênh thứ tư của RGB là alpha, không phải màu
        close(color(Sample { psb: true, ..sample(RGB, &[200, 100, 50, 0]) }).await.1, [200, 100, 50]);
    }

    #[tokio::test]
    async fn large_images_are_scaled_down() {
        let (size, rgb) = color(Sample { size: (5001, 2000), ..sample(RGB, &[200, 100, 50]) }).await;
        assert_eq!(size, (1251, 500));
        close(rgb, [200, 100, 50]);
    }

    #[tokio::test]
    async fn does_not_download_layers() {
        let source = Sample { layers: 5_000_000, ..sample(RGB, &[1, 2, 3]) }.bytes();
        assert!(matches!(open(&source).await.unwrap(), Some(Picture::Composite(_))));
        assert!(source.1.load(Ordering::Relaxed) < 100_000);
    }

    #[tokio::test]
    async fn falls_back_to_embedded_thumbnail_without_composite() {
        let mut resources = Vec::new();
        let mut add = |id: u16, data: &[u8]| {
            resources.extend(b"8BIM");
            resources.extend(id.to_be_bytes());
            resources.extend([0, 0]);
            resources.extend((data.len() as u32).to_be_bytes());
            resources.extend(data);
        };
        add(1057, &[0, 0, 0, 1, 0, 0]);
        let mut thumbnail = vec![0; 28];
        thumbnail[3] = 1;
        thumbnail.extend([0xFF, 0xD8]);
        add(1036, &thumbnail);
        let source = Sample { resources, ..sample(RGB, &[1, 2, 3]) }.bytes();
        assert_eq!(open(&source).await.unwrap(), Some(Picture::Thumbnail(vec![0xFF, 0xD8])));
    }

    #[tokio::test]
    async fn broken_files_are_errors_not_panics() {
        let whole = sample(RGB, &[200, 100, 50]).bytes().0;
        for len in 0..whole.len() {
            assert!(open(&Bytes(whole[..len].to_vec(), AtomicU64::new(0))).await.is_err(), "{len}");
        }
        for at in 0..whole.len() {
            let mut bytes = whole.clone();
            bytes[at] = 0xFF;
            let _ = open(&Bytes(bytes, AtomicU64::new(0))).await;
        }
    }

    /// File thật do phần mềm khác tạo: `PSD_FILE=... PSD_OUT=... cargo test real_file -- --ignored`.
    #[tokio::test]
    #[ignore]
    async fn real_file() {
        let source = Bytes(std::fs::read(std::env::var("PSD_FILE").unwrap()).unwrap(), AtomicU64::new(0));
        let Some(Picture::Composite(jpeg)) = open(&source).await.unwrap() else { panic!("không có ảnh ghép") };
        std::fs::write(std::env::var("PSD_OUT").unwrap(), jpeg).unwrap();
    }
}
