# A week stands in for the baseline

Whether today's work is normal depends on the weather, so it takes a **Baseline**. The card can only see about ten days of history, and the companion integration that will remember longer does not exist yet. Until then `WeekLine` fits a straight line through the past seven days: how hard the system worked against how cold or hot it was outside. It compares blocks of six hours, because a system runs and rests too unevenly within a single hour to be judged by it.

## Consequences

- With fewer than six usable blocks, or a week of nearly constant weather, the card gives no verdict instead of guessing.
- Weather outside the range of that week is reported as "colder than seen" or "hotter than seen", not as unusual behaviour.
- A slow change, such as a filter clogging over months, is invisible to it. That needs the integration.
- Nothing may depend on it being a line. The rest of the card asks what work to expect at a temperature, and for a verdict.
