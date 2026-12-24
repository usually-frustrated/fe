# fe standards

**Drafts for discussion.** These proposals describe agreements that independent tools could implement. The website’s [ten chapters](../site/concepts/) follow one request through them. Each draft identifies the gap, a proposed contract, an example, conformance checks, current implementation evidence and features that would depend on it.

## What an organization could adopt

Start with one boundary. A browser-ready ES module can be useful without a source release. A standalone application can use NATIVES without adopting micro-frontends. A team can expose metadata about an existing package without requiring its author to package it again.

| Draft | Agreement | Feature that would build on it |
| --- | --- | --- |
| [Identity](identity.md) | Separate a name from its origin and location | Search internal and community catalogs |
| [Contracts](contracts.md) | Describe exports, ownership and lifecycle | Inspect nano-modules and check consumers |
| [Composition](composition.md) | Import code and optionally mount UI | Integrate a remote built by another tool |
| [Trust](trust.md) | Connect a reviewed source to a delivered asset | Admit or isolate third-party modules |
| [Dependencies](dependencies.md) | Share a selection and distribute ownership | Self-service additions and coordinated upgrades |
| [NATIVES](natives.md) | Discover scoped capabilities and coordinate their lifetimes | Attach telemetry when a provider appears |
| [Source](source.md) | Preserve a revision and its build inputs | Recompile for a new browser target |
| [Graph](graph.md) | Attribute relationships to specific evidence | Explain the impact of a change |
| [Instrumentation](instrumentation.md) | Correlate observations without exposing sensitive data | Trace a request across module boundaries |
| [Agents](agents.md) | Give tools scoped, machine-readable answers | Let an agent find an existing export before creating one |

## How the features fit together

| Workflow | Standards involved | What would count as evidence |
| --- | --- | --- |
| Reuse a package from GitHub or npm | Identity, trust, composition, dependencies | Resolved browser entry, reviewed revision, compatible imports |
| Share an authenticated exporter | Contracts, NATIVES, trust | Public export, required permissions and server enforcement |
| Change a shared SDK | Dependencies, graph, agents | Declared consumers and compatibility results for each |
| Rebuild a release | Source, trust, graph | Prior and new build records linked to the same source |
| Investigate a slow screen | Instrumentation, graph | Session-scoped observations with delivery and request times separated |

## Evaluate it in a pilot

Choose two screens owned by different teams and one shared SDK. Record which repositories a developer or coding agent needs to inspect before changing the SDK. Run the same exercise with the [CLI](agents.md) and compare what was found against the actual imports. Track missed consumers, false positives, manual approvals and time to a verified change.

Today `fe inspect` reads a configured manifest. An empty consumer list can mean that a dependency was never registered. Review the source and run the host before deciding a removal is safe.

## Contributing a standard

Describe one interoperability problem and the smallest observable agreement that solves it. Include an independent consumer, a failing case and the behavior when evidence is missing. Separate the contract from organization policy. A proposal is ready for implementation review when another team can describe how to test it without using a particular framework. These checks are design criteria until backed by executable tests.
