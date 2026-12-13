//! Updates come from this repository's GitHub releases. The installer is only run
//! when it matches the SHA-256 that GitHub publishes for the release file.
//! Windows' own curl.exe does the transfer.
use crate::files::digest;
use anyhow::{ensure, Context, Result};
use serde::Deserialize;
use std::{path::PathBuf, process::Command};

pub const REPOSITORY: &str = "https://github.com/toxyyy/SConfig";
const LATEST: &str = "https://api.github.com/repos/toxyyy/SConfig/releases/latest";

#[derive(Deserialize)]
pub struct Release {
    pub tag_name: String,
    #[serde(default)]
    pub assets: Vec<Asset>,
}
#[derive(Deserialize)]
pub struct Asset {
    pub name: String,
    pub browser_download_url: String,
    pub digest: Option<String>,
}

fn version(text: &str) -> Option<(u64, u64, u64)> {
    let mut parts = text.strip_prefix('v').unwrap_or(text).split('.');
    let mut next = || parts.next()?.parse().ok();
    let found = (next()?, next()?, next()?);
    parts.next().is_none().then_some(found)
}

/// The version and installer of a release, if it is newer than `current`
/// and can be verified.
pub fn newer<'a>(release: &'a Release, current: &str) -> Option<(&'a str, &'a Asset)> {
    if version(&release.tag_name)? <= version(current)? {
        return None;
    }
    let asset = release.assets.iter().find(|a| {
        a.name.ends_with("-setup.exe")
            && a.browser_download_url
                .starts_with(&format!("{REPOSITORY}/releases/download/"))
            && a.digest.as_ref().is_some_and(|d| d.starts_with("sha256:"))
    })?;
    Some((release.tag_name.trim_start_matches('v'), asset))
}

pub(crate) fn curl(args: &[&str]) -> Result<Vec<u8>> {
    let root = std::env::var_os("SystemRoot").context("Windows folder unavailable.")?;
    let mut command = Command::new(PathBuf::from(root).join("System32/curl.exe"));
    command.args([
        "--silent",
        "--show-error",
        "--fail",
        "--location",
        "--proto",
        "=https",
        "--max-time",
        "600",
        "--user-agent",
        "SConfig",
    ]);
    command.args(args);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // no console window
    }
    let output = command.output().context("Could not connect to the internet.")?;
    ensure!(
        output.status.success(),
        "Could not connect: {}",
        String::from_utf8_lossy(&output.stderr).trim()
    );
    Ok(output.stdout)
}

pub fn latest() -> Result<Release> {
    serde_json::from_slice(&curl(&[LATEST])?).context("GitHub sent an unreadable release.")
}

/// Downloads the newer installer and returns its path once the checksum matches.
pub fn download(current: &str) -> Result<PathBuf> {
    let release = latest()?;
    let (_, asset) = newer(&release, current).context("There is no newer version.")?;
    let folder = tempfile::Builder::new()
        .prefix("sconfig-update-")
        .tempdir()?
        .keep();
    let path = folder.join("SConfig-setup.exe");
    let target = path.to_str().context("Unusable temporary folder.")?;
    curl(&["--output", target, &asset.browser_download_url])?;
    let found = format!("sha256:{}", digest(&std::fs::read(&path)?));
    if Some(&found) != asset.digest.as_ref() {
        let _ = std::fs::remove_file(&path);
        anyhow::bail!("The downloaded update was damaged or altered, so it was not installed.");
    }
    Ok(path)
}
