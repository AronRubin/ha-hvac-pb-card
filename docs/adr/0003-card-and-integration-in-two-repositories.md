# The card and the integration live in two repositories

Home Assistant's Marketplace installs a repository as a card or as an integration, never both. An integration can carry a card inside it, which means one install and versions that always match, but then a fix to the card needs a restart of Home Assistant and the card cannot be used without the integration. We chose two repositories: the card here, and later the integration `hvac_analyzer` in `ha-hvac-pb`.

## Consequences

- The card must work without the integration. It asks once for the integration's version, and "unknown command" means it is not installed.
- The two can drift apart, so each must cope with an older version of the other.
- Don't ship a copy of the card inside the integration: both copies would claim the same element name.
