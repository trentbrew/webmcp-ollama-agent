# Chrome Web Store Listing — WebMCP Local Agent

> Last Updated: 2026-09-09
> Target Release: v1.0.1

---

## Store Listing

**Extension Name** [REQUIRED]
WebMCP Local Agent

*(Character count: 18 / 75)*

**Short Description** [REQUIRED]
Inspect and run the WebMCP tools any page exposes — with a local model. No API key, no account, nothing leaves your machine.

*(Character count: 121 / 132)*

**Detailed Description** [REQUIRED]
WebMCP Local Agent is a developer inspection and debugging tool that lets you discover, test, and run Model Context Protocol (WebMCP) tools registered on web pages alongside a local AI model.

Inspect, debug, and automate tools directly in your browser:
• Tool Inspector: Instantly view all WebMCP tools exposed by the active page, including names, schemas, arguments, and return types.
• Live Execution & Tracing: Trigger page tools manually or test them in real time with detailed parameter inputs and structured call traces.
• Local Model Side Panel: Chat with your local AI model (such as Ollama) right beside your active webpage to orchestrate tools without cloud latency or third-party API fees.
• Knowledge & Graph Explorer: View entity memory, ontologies, and operational logs generated during tool runs.
• Tab-Scoped Workspaces: Inspect tools on the tab in front of you without clutter or cross-tab pollution.

How to use WebMCP Local Agent:
1. Ensure Ollama or your favorite local model server is running (default: http://127.0.0.1:11434).
2. Open the Chrome side panel by clicking the WebMCP extension icon in your toolbar.
3. Browse to any web page or web app implementing WebMCP tools.
4. Explore available tools in the MCP tab, or ask the side panel agent to interact with the page for you.
5. Review real-time execution traces, input parameters, and results in the Traces tab.

Privacy & Local-First Architecture:
WebMCP Local Agent does not require an account, API keys, or cloud subscriptions. All inference happens on your machine via your configured local model host. No page content, prompts, browsing history, or telemetry are ever sent to external cloud servers. Everything stays private on your computer.

Support & Source Code:
WebMCP Local Agent is open source. For documentation, troubleshooting, feedback, or feature requests, visit our GitHub repository:
https://github.com/trentbrew/webmcp-ollama-agent

**Category** [REQUIRED]
Developer Tools

**Single Purpose** [REQUIRED]
Inspect, test, and debug Model Context Protocol (WebMCP) tools exposed by web pages using a local AI side panel.

**Primary Language** [REQUIRED]
English

---

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `public/icons/icon128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 PNG | ✅ Ready | `screenshots/store/a.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 PNG | ✅ Ready | `screenshots/store/b.png` |
| Screenshot 3 [RECOMMENDED] | 1280×800 PNG | ✅ Ready | `screenshots/store/c.png` |
| Small Promo Tile [RECOMMENDED] | 440×280 PNG | ✅ Ready | `screenshots/store/a-promo.png` |
| Promo Tile 2 | 440×280 PNG | ✅ Ready | `screenshots/store/b-promo.png` |
| Promo Tile 3 | 440×280 PNG | ✅ Ready | `screenshots/store/c-promo.png` |
| Marquee Promo Tile | 1400×560 PNG | ⬜ Optional | N/A |

### Screenshot Notes
- **Screenshot 1 (`screenshots/store/a.png`)**: Side-panel view illustrating interactive chat with local AI executing WebMCP tools alongside an active web application.
- **Screenshot 2 (`screenshots/store/b.png`)**: Tool registry and inspector tab showing detected page tools, argument schemas, and execution status.
- **Screenshot 3 (`screenshots/store/c.png`)**: Traces and graph inspection view displaying structured execution logs, entity relationships, and operational timeline.

---

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `sidePanel` | permissions | The entire user interface is hosted in Chrome's dedicated side panel so developers can inspect and debug tools alongside the target page without obscuring page content. |
| `tabs` | permissions | Scopes tool inspection, tracing, and agent conversations to the developer's active tab. Used to read the active tab URL and title to label sessions and follow context across tab switches. |
| `activeTab` | permissions | Grants targeted debugging and interaction access to the active tab upon explicit user interaction. |
| `scripting` | permissions | Injects the WebMCP detection bridge into pages that were already open before extension installation or reload, preventing the need to manually refresh all open tabs. |
| `storage` | permissions | Persists developer settings (e.g. local model host, active parameters), session history, and execution traces within the local browser profile. No data is synchronized to external servers. |
| `declarativeNetRequest` | permissions | Adjusts origin headers exclusively on network requests directed to the user-configured local inference endpoint (e.g. `http://127.0.0.1:11434`) so that the local AI server accepts browser requests. Does not intercept or alter normal web browsing traffic. |
| `http://127.0.0.1/*`, `http://localhost/*` | host_permissions | Allows the side panel agent to communicate with locally running AI models (such as Ollama) hosted on the developer's machine. |
| `http://*/*`, `https://*/*` | host_permissions | WebMCP is an open web platform protocol that can be exposed by any website or web application. The extension must be able to detect and inspect tools registered on any page the developer chooses to navigate to and test. |

---

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | No | No | Not collected | No |
| Health info | No | No | Not collected | No |
| Financial info | No | No | Not collected | No |
| Authentication info | No | No | Not collected | No |
| Personal communications | No | No | Not collected | No |
| Location | No | No | Not collected | No |
| Web history | No | No | Not collected | No |
| User activity | No | No | Not collected | No |
| Website content | No* | No | Accessed locally on active tab solely to inspect declared WebMCP tools and execute developer-authorized tool calls. *Only relayed to the user's locally configured model endpoint (e.g., http://127.0.0.1:11434). Never transmitted to any remote developer or third-party server. | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

---

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
https://github.com/trentbrew/webmcp-ollama-agent/blob/main/PRIVACY.md

*(Raw markdown text below is also available in the repository root at `PRIVACY.md`)*

```markdown
# Privacy Policy — WebMCP Local Agent

Last updated: September 9, 2026

## Summary
WebMCP Local Agent does not collect, transmit, or sell your data. There are no user accounts, no login screens, no analytics, no telemetry trackers, and no developer cloud servers. Everything the extension reads stays strictly inside your local browser profile, except for prompts and tool payloads sent to the local model host you configure — which by default is a program running on your own computer.

The extension is strictly scoped to the active tab you are viewing. It does not read, aggregate, or monitor browsing activity across background tabs.

## What the Extension Accesses
- The Active Tab: Content scripts detect WebMCP tools registered by the page, read their names, descriptions, and schemas, and relay tool invocations and results to the side panel.
- Active Tab Title and URL: Used to label conversations and keep tool traces scoped to the current page.
- User Input: Questions, prompts, and tool parameters entered into the side panel.

## Data Transmission
- Local Model Host: Your prompts and tool schemas are dispatched only to the local model endpoint specified in Settings (defaulting to http://127.0.0.1:11434). No remote third-party AI APIs are used unless you deliberately configure a custom remote endpoint.
- Nowhere Else: The extension makes no other network requests, contacts no developer-operated analytics or telemetry endpoints, and uses no crash-reporting services.

## Data Storage
- chrome.storage.local & chrome.storage.session: Stores conversation history, developer preferences, and tool execution traces locally.
- Origin Private File System (OPFS): Stores local relational graph and operational log data for the debugger.
All stored data resides within your local Chrome profile and is wiped if you uninstall the extension.

## Contact
For questions or concerns, please open an issue at:
https://github.com/trentbrew/webmcp-ollama-agent
```

---

## Distribution

**Visibility**: Public
**Regions**: All regions

---

## Developer Info

**Publisher Name** [REQUIRED]
Trent Brewster

**Contact Email** [REQUIRED]
trentbrewster@gmail.com

**Support URL / Issues** [RECOMMENDED]
https://github.com/trentbrew/webmcp-ollama-agent/issues

**Homepage URL** [RECOMMENDED]
https://github.com/trentbrew/webmcp-ollama-agent

---

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.1 | 2026-09-09 | Production release readiness for Chrome Web Store: full WebMCP tool inspector, traces viewer, local Ollama side-panel chat, graph and entity debugger, active-tab scoping, optimized packaging. | Ready for Submission |
| 1.0.0 | 2025-10-19 | Initial public release with basic WebMCP tool runner and chat interface. | Published |

---

## Review Notes

### Key Architecture Details for Reviewers
1. **Broad Host Permissions (`http://*/*`, `https://*/*`)**:
   WebMCP is an open standard designed to be embedded on any web page (analogous to the JavaScript console or DOM inspector). An inspector extension cannot predict which domains developers will use to build and test WebMCP tools. Data is only accessed on the active tab and remains entirely on the user's local machine.
2. **`declarativeNetRequest` Permission**:
   Local Ollama / model servers enforce origin checks that reject standard browser extension origins. A single declarative rule adjusts the Origin header strictly for requests targeted at the configured local host (`http://127.0.0.1:11434` or user-defined host). It never modifies traffic for external websites.
3. **No Cloud Dependency**:
   Reviewers can verify functionality by running Ollama locally with `ollama run llama3.2` or any lightweight model, opening the side panel, and navigating to any page registering `navigator.modelContext`.
