# WordHarvest

**An AI-powered vocabulary collector for Obsidian.**

WordHarvest lets you look up unfamiliar English words directly in Obsidian and collect them in a single vocabulary file for later review.

## Features

- **AI Contextual Lookup** — Get word explanations based on the surrounding text.
- **Vocabulary Collection** — Save words, Chinese meanings, English definitions, and example sentences with Chinese translations in a single vocabulary file.
- **Source Linking** — Navigate from saved vocabulary entries back to their original sources.
- **Duplicate Detection** — Prevent duplicate vocabulary entries.
- **Flexible AI Providers** — Supports DeepSeek and OpenAI-compatible APIs.

## Installation

1. Download `WordHarvest-1.0.0.zip` from the [latest release](https://github.com/robinx-1010/WordHarvest/releases/latest).

2. Extract the ZIP file.

3. Move the extracted `wordharvest` folder into your Obsidian vault's plugin directory:

   ```text
   <YourVault>/.obsidian/plugins/
   ```

   **Note:** The plugin directory should have the following structure:

   ```text
   .obsidian/plugins/
   └── wordharvest/
       ├── main.js
       ├── manifest.json
       ├── styles.css
       ├── README.md
       └── LICENSE
   ```

4. Go to **Settings → Community plugins** and click the reload icon (↻) next to **Installed plugins** to reload the plugin list.

![Installation-Step4](images/Installation-Step4.png)

5. Enable **WordHarvest** in the updated list.

## Configuration

1. Open the WordHarvest settings in Obsidian.
2. Select an AI provider. DeepSeek is the default provider.
3. Enter your own API Key and save it.
4. For OpenAI-compatible services, also configure the Model and Base URL.
5. Save your settings.

**Note:** You must provide your own API Key. WordHarvest does not include a shared key or free API quota. Provider usage may incur charges.

## Usage

1. Open a Markdown note in Obsidian.
2. Select an English word and right-click.
3. Choose **AI 查词**.
4. Review the generated explanation in the sidebar.
5. Click **Save** to add the word to your vocabulary file, or **Cancel** to discard it.

By default, vocabulary entries are saved to:

```text
WordHarvest/Vocabulary.md
```

### First-time use

When using WordHarvest for the first time, you will be prompted to allow the plugin to add block IDs to your notes.  
Block IDs are used to link saved vocabulary entries back to their original locations in your notes.  
Accept the permission request to enable the **Source Linking** feature.   
You may decline this permission without affecting any other features of WordHarvest.  
WordHarvest only adds block IDs for navigation. It does not rewrite or replace your original text.

## Privacy

- API Keys are stored using Obsidian SecretStorage.
- When you request a lookup, the selected word and relevant surrounding context are sent to your configured AI provider.
- WordHarvest does not include telemetry or automatically upload your notes.
- Only use trusted AI providers with content you are comfortable sharing.
- Never share your API Key or commit local configuration files containing secrets.

## Known Limitations

- Only supports single English words for now.
- Block ID support is limited to ordinary paragraphs; lists, tables, quotes, and other structures use fallback links.
- Desktop only. Other platforms and unsupported Obsidian versions have not been verified.

## Requirements

- Obsidian Desktop.
- An API Key from a supported AI provider.
- Tested environment: Windows with Obsidian 1.15.1.

## License

MIT License. Copyright (c) 2026 WordHarvest Contributors.

See [LICENSE](LICENSE) for details.
