# Alfred Writing Assistant Fork (OpenAI-Compatible)

This repository is forked from [chrisgrieser/alfred-writing-assistant](https://github.com/chrisgrieser/alfred-writing-assistant).

This fork is based on version `1.7.3`.
It is for the poor guys who do not have access to Apple Intelligence and are also blocked by major US AI service providers.

Enhanced with customized AI API endpoint customization and access token input.

## What Is Added in This Fork

- Configurable OpenAI-compatible endpoint from Alfred Workflow Configuration.
- Configurable API key input from Alfred Workflow Configuration.
- Configurable model/version input from Alfred Workflow Configuration.
- Improved error messages for API/auth/response failures.

## Security Notes

- API keys are not committed in this repository.
- Set credentials in Alfred Workflow Configuration (`alfred_apikey`) or via `OPENAI_API_KEY` in `~/.zshenv`.

## License

This fork keeps the upstream MIT license. See `LICENSE`.
