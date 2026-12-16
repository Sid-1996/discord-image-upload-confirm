# Discord / Stoat Image Upload-to-Link Extension for Chrome & Edge

**README languages:** [繁體中文](README.md) · [简体中文](README.zh-CN.md) · English · [日本語](README.ja.md) · [한국어](README.ko.md)

🌐 [Project website and installation guide](https://sid-1996.github.io/discord-image-upload-confirm/en/)

A Chrome / Edge extension that uploads pasted or dropped images from Discord or Stoat web pages to Uguu, Catbox, or ImgLink, then inserts the resulting URL into the message composer. Images are sent to the third-party host you choose; Discord or Stoat receives a text URL, not an image attachment.

## Why use an image URL?

This project responds to users' concerns about strict AI/hash review of images uploaded directly to Discord, including false positives that may lead to account restrictions. With this extension, the third-party host stores the image and Discord receives an external image URL in the message. Discord may still fetch and cache the preview, and may still review the link or preview. Because the image is not uploaded as a direct attachment, this different delivery and storage path may be treated more leniently in practice, but it does not guarantee avoidance of review or restrictions.

If you cannot upload an image directly in Discord or Stoat, or need to turn a pasted image into a shareable link, this extension sends it to your chosen image host and places the URL back in the composer. It is not a Discord bot and never sends the message for you.

## Features

- Intercept images only in selected servers or channels, across the whole site, or disable interception.
- Review images and choose a host before uploading, or enable automatic upload.
- See file-reading status, elapsed upload time, and actionable error details. Cancel a batch or skip its current image.
- Retry a failed image with the other host. ImgLink requires your own API key.
- Get a toolbar badge and menu notice when a new release exists; the extension never downloads or updates itself.
- Detect newly uploaded duplicate images using a chunked local hash; reuse an existing URL or upload again.
- Search upload history, filter by host or date, copy or delete entries, and manually check whether an image link loads.

## Install

1. Download and extract this project, or download the ZIP from [GitHub Releases](https://github.com/Sid-1996/discord-image-upload-confirm/releases).
2. Open `chrome://extensions` (Edge: `edge://extensions`) and enable **Developer mode**.
3. Select **Load unpacked** and choose the extracted folder containing `manifest.json`.
4. Reload your Discord or Stoat tab.

For ImgLink, add your API key under the extension's **Details → Extension options**. Uguu and Catbox do not require an account.

## Usage

The interception list is empty by default, so normal image uploads are unaffected. In the target channel, click the extension toolbar icon to add the current channel or its whole server. You can also paste a channel URL into the options page to manage the list.

After an upload succeeds, the URL is inserted into the existing message composer. Review it before sending. The options page stores up to 200 history entries. Duplicate detection applies only to new uploads that have a hash; older history entries cannot be checked retroactively. A failed link check does not prove that an image was deleted; the host may restrict loading.

## Screenshots

| Interception scope | Upload confirmation |
| :---: | :---: |
| ![Interception scope](docs/screenshots/popup.png) | ![Upload confirmation](docs/screenshots/modal.png) |

![Options page](docs/screenshots/options.png)

## Privacy and notes

Images are sent to the third-party host you select. Anyone with an image URL may be able to view it, and a host may remove files under its own policies. The chunked hash is stored locally to detect identical images; it does not contain the image itself. See the [privacy policy](PRIVACY.md) for details.

This extension is not affiliated with Discord, Stoat, Uguu, Catbox, or ImgLink. Follow your community rules and each service's terms.

## Development and license

The interface supports Traditional Chinese, Simplified Chinese, English, Japanese, and Korean, following the browser language. After changing code, reload the extension on its management page and refresh Discord / Stoat.

[MIT License](LICENSE) © Sid-1996 · [Report an issue](https://github.com/Sid-1996/discord-image-upload-confirm/issues)
