# WordHarvest

**An AI-powered vocabulary collector for Obsidian.**

WordHarvest helps you look up unfamiliar English words, phrases, and sentences directly in Obsidian and collect them in a single vocabulary file for later review.

## What's new in 2.0.0

Compared with the initial release, WordHarvest 2.0.0 adds the following capabilities:

- Look up English phrases and translate complete sentences.
- Navigate to original text and highlight saved words.
- Edit AI-generated results before saving them.
- Sort vocabulary entries alphabetically.
- Redesign the layout of vocabulary entries.

For detailed changes across all versions, see the [Changelog](#changelog).

## Functions

- **AI contextual lookup** — Get word explanations based on the surrounding text.
- **Phrase lookup and sentence translation** — Look up English phrases and translate complete sentences.
- **Vocabulary collection** — Save words, phrases, and sentences along with their AI-generated explanations or translations in a single vocabulary file.
- **Source linking** — Navigate from saved entries back to their original locations.
- **Word-level highlighting** — Highlight saved text in its original paragraph.
- **Editable AI results** — Edit AI-generated explanations and translations before saving them.
- **Alphabetical sorting** — Sort vocabulary entries alphabetically for easier review.
- **Duplicate detection** — Prevent duplicate entries.
- **Flexible AI providers** — Support DeepSeek and OpenAI-compatible APIs.


## Installation

1. Download `WordHarvest-2.0.0.zip` from the [latest release](https://github.com/robinx-1010/WordHarvest/releases/latest).

2. Extract the ZIP file.

3. Move the extracted `WordHarvest` folder into your Obsidian vault's plugin directory:

   ```text
   <YourVault>/.obsidian/plugins/
   ```

   **Note:** The plugin directory should have the following structure:

   ```text
   .obsidian/plugins/
   └── WordHarvest/
       ├── images
       ├── main.js
       ├── manifest.json
       ├── styles.css
       ├── README.md
       └── LICENSE
   ```


4. Go to **Settings → Community plugins** and click the reload icon or restart Obsidian. Verify that WordHarvest is listed as v2.0.0.

![Installation-Step4](images/Installation-Step4.png)

5. Enable **WordHarvest** in the updated list.

## Configuration

1. Open the WordHarvest settings in Obsidian.
2. Select an AI provider. DeepSeek is the default provider.
3. Enter your own API Key and save it.
4. For OpenAI-compatible services, also configure the Model and Base URL.
5. Configure the vocabulary file location and alphabetical sorting preference.
6. Save your settings.

**Note:** You must provide your own API Key. WordHarvest does not include a shared key or free API quota. Provider usage may incur charges.

## Usage

1. Open a Markdown note in Obsidian.

2. Select an English word, phrase, or sentence.

3. Right-click and choose **Look up in WordHarvest**.

4. Review the generated explanation in the sidebar. You can edit the results before saving.

5. Click **Add to list** to save the entry to your vocabulary file, or **Cancel** to discard it.

By default, vocabulary entries are saved to:

```text
WordHarvest/Vocabulary.md
```
The folder and file are created automatically on first save.

### Navigating to the original source

Click a saved vocabulary entry in the vocabulary file to return to its original location.

WordHarvest opens the source note and highlights the saved word in its original paragraph.

This feature supports both Reading View and Live Preview.

### Alphabetical sorting

To keep your vocabulary entries in alphabetical order, enable **Sort alphabetically (A→Z)** in the WordHarvest settings.

### Existing vocabulary files

When upgrading from an earlier version, WordHarvest automatically converts older source links to the current link format.

A backup of the original vocabulary file is created before conversion.

## Privacy

- API Keys are stored using Obsidian SecretStorage.
- When you request a lookup, the selected text and relevant surrounding context are sent to your configured AI provider.
- WordHarvest does not include telemetry or automatically upload your notes.
- Only use trusted AI providers with content you are comfortable sharing.
- Never share your API Key or commit local configuration files containing secrets.

## Known Limitations

- Desktop only. 

## Requirements

- Obsidian Desktop.
- An API Key from a supported AI provider.
- Tested environment: Windows with Obsidian 1.15.1.

## Changelog

### 2.0.0

- Added phrase lookup and sentence translation.
- Improved source navigation with word-level highlighting.
- Added editable AI-generated results.
- Added alphabetical sorting for vocabulary entries.

### 1.0.0

- Initial release.
- AI contextual word lookup.
- Vocabulary collection with Chinese meanings, English definitions, and example sentences.
- Source linking using block IDs.
- Duplicate detection.
- DeepSeek and OpenAI-compatible API support.

## License

MIT License. Copyright (c) 2026 WordHarvest Contributors.

See [LICENSE](LICENSE) for details.
