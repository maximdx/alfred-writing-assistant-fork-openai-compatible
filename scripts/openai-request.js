#!/usr/bin/env osascript -l JavaScript
ObjC.import("stdlib");
const app = Application.currentApplication();
app.includeStandardAdditions = true;
//──────────────────────────────────────────────────────────────────────────────

/** @param {string} filepath @param {string} text */
function writeToFile(filepath, text) {
	const str = $.NSString.alloc.initWithUTF8String(String(text));
	str.writeToFileAtomicallyEncodingError(String(filepath), true, $.NSUTF8StringEncoding, null);
}

//──────────────────────────────────────────────────────────────────────────────

/** @param {string} value */
function shellQuote(value) {
	return `'${String(value).replace(/'/g, "'\\''")}'`;
}

/** @param {string[]} values */
function firstNonEmpty(values) {
	return values.find((value) => value && String(value).trim()) || "";
}

/** @param {string} raw */
function normalizeEndpoint(raw) {
	const fallback = "https://api.openai.com/v1/chat/completions";
	const endpoint = String(raw || "").trim();
	if (!endpoint) return fallback;

	const withoutTrailingSlashes = endpoint.replace(/\/+$/, "");
	return /\/v1\/chat\/completions$/.test(withoutTrailingSlashes)
		? withoutTrailingSlashes
		: `${withoutTrailingSlashes}/v1/chat/completions`;
}

/** @param {string} name */
function getenv(name) {
	const value = $.NSProcessInfo.processInfo.environment.objectForKey(name);
	return value ? value.js : "";
}

function readApiKeyFromZshenv() {
	try {
		return app
			.doShellScript('. "$HOME/.zshenv" 2>/dev/null; printf "%s" "$OPENAI_API_KEY"')
			.trim();
	} catch {
		return "";
	}
}

/** @param {unknown} err */
function stringifyError(err) {
	if (!err) return "";
	if (typeof err === "string") return err;
	if (typeof err === "object") {
		// @ts-ignore JXA runtime object shape
		if (err.message) return String(err.message);
	}
	return String(err);
}

//──────────────────────────────────────────────────────────────────────────────

/** @type {AlfredRun} */
// biome-ignore lint/correctness/noUnusedVariables: Alfred run
function run(argv) {
	const selection = argv[0] || ""; // do not trim, so rephrased text has same whitespace
	const processEnv = $.NSProcessInfo.processInfo.environment;
	const apiKeyFromAlfred = processEnv.objectForKey("alfred_apikey")?.js || "";
	const apiKey = firstNonEmpty([apiKeyFromAlfred, readApiKeyFromZshenv()]).trim();
	if (!apiKey) {
		return "ERROR auth: Missing API key. Set workflow variable `alfred_apikey` or `$OPENAI_API_KEY` in `~/.zshenv`.";
	}

	const endpoint = normalizeEndpoint(
		firstNonEmpty([
			getenv("openai_endpoint"),
			getenv("openai_base_url"),
			getenv("openai_api_base"),
			getenv("openai_url"),
		]),
	);

	const prompt = getenv("static_prompt") + " " + selection;
	// Needs division by 10, since Alfred workflow config does not allow setting
	// decimal values in its number sliders.
	const temperatureRaw = Number.parseInt(getenv("temperature"), 10);
	const frequencyPenaltyRaw = Number.parseInt(getenv("frequency_penalty"), 10);
	const temperature = Number.isFinite(temperatureRaw) ? temperatureRaw / 10 : 0.5;
	const frequencyPenalty = Number.isFinite(frequencyPenaltyRaw) ? frequencyPenaltyRaw / 10 : 0;

	const data = {
		model: getenv("openai_model") || "gpt-4o-mini",
		messages: [{ role: "user", content: prompt }],
		temperature,
		// biome-ignore lint/style/useNamingConvention: not defined by me
		frequency_penalty: frequencyPenalty,
	};

	// write to file as send request via `--data-binary` to avoid escaping issues
	const dataCache = getenv("alfred_workflow_cache") + "/request-data.json";
	writeToFile(dataCache, JSON.stringify(data));

	let response = "";
	try {
		response = app.doShellScript(
			`curl --silent --show-error --max-time 30 ${shellQuote(endpoint)} \
			-H 'Content-Type: application/json' \
			-H ${shellQuote("Authorization: Bearer " + apiKey)} \
			--data-binary @${shellQuote(dataCache)}`,
		);
	} catch (error) {
		return `ERROR network: ${stringifyError(error)}`;
	}

	if (!response) return "ERROR: No response from OpenAI API.";
	let obj;
	try {
		obj = JSON.parse(response);
	} catch {
		const sanitizedResponse = response.replace(/\s+/g, " ").trim().slice(0, 220);
		return `ERROR parse: Endpoint did not return valid JSON. ${sanitizedResponse}`;
	}

	if (obj.error) {
		const code =
			(typeof obj.error === "object" && (obj.error.code || obj.error.type || obj.error.status)) ||
			obj.code ||
			"api_error";
		const message =
			(typeof obj.error === "string" && obj.error) ||
			(typeof obj.error === "object" &&
				(obj.error.message || obj.error.detail || obj.error.error_description)) ||
			obj.message ||
			"Request failed.";
		return `ERROR ${code}: ${message}`;
	}

	const content = obj?.choices?.[0]?.message?.content ?? obj?.choices?.[0]?.text;
	if (typeof content !== "string" || !content) {
		return "ERROR response: No completion content found in API response.";
	}

	return content;
}
