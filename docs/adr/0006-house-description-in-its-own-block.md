# The house description is a block of its own

Settings live in each user's dashboard, so a renamed setting breaks other people's cards. Everything about the house is saved under `house`, with a version number, and how the card looks sits beside it. The companion integration can then take over the block whole, and a second card can copy it. Once the card is public, names are only added, never changed or reused.

## Considered options

- **Everything at the top level.** We started this way, and the settings are shorter. But the border between house and look is then known only to the code, so a later setting can land on the wrong side.
- **Rooms and sensors linked to Home Assistant's areas instead of copied.** They would follow renames by themselves, but moving a sensor to another area would silently change what the card says.

## Consequences

- If a name has to change after all, the card reads the old version and the dialog saves the new one.
- A room or sensor renamed in Home Assistant has to be updated in the dialog.
