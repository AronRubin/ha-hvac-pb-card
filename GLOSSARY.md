# HVAC and plumbing visualizer

A Home Assistant card and companion integration that explain what a home's heating, cooling and hot water system is doing.

## Language

**House**:
The building, with its **Rooms**, its volume and the weather around it. Comfort, **Load** and heat lost outdoors belong to the house, not to a **System**.
_Avoid_: Home, building, site

**System**:
Equipment joined by at least one **Circuit**. A house can have several, such as a furnace with air conditioning and a separate water heater.
_Avoid_: Unit, installation, plant

**Part**:
One piece of equipment in a **System** that the picture can show, such as a burner, fan, filter, coil or tank.
_Avoid_: Component, node, device (that is Home Assistant's word)

**Circuit**:
The path of something that flows through a **System**. It is closed when it goes round, like room air, boiler water or working fluid, and open when it enters and leaves, like burner gas or fresh air.
_Avoid_: Loop (for an open one), line, link

**Heat flow**:
Heat passing from one place or circuit to another, such as from flame to room air or from the rooms to the outdoors. What a **Circuit** carries round is not itself a heat flow.
_Avoid_: Energy flow, transfer

**Room**:
A place in the house with its own readings, such as temperature, humidity or an open window.
_Avoid_: Area (that is Home Assistant's word), space

**Zone**:
What one thermostat, damper, valve or indoor head controls. It holds the target and serves one or more **Rooms**; a room can be served by several zones.
_Avoid_: Room, area

**First read**:
What the card says before anyone touches it: what the system is doing and whether that matches its **Baseline**.
_Avoid_: Status, summary, headline

**Baseline**:
How this particular system usually behaves under given conditions, learned from its own past.
_Avoid_: Normal range, average, benchmark

**Best seen**:
The best a system has shown repeatedly in one mode, compared under similar conditions, never a single calm day. It is the reference where one direction is plainly better, such as how readily equipment starts or how hard a fan works for the same airflow. Heat used is compared with the **Baseline** instead.
_Avoid_: Baseline (that is the usual), optimum, record

**Frequent starts**:
Equipment starting more often than its kind should. A short **Run** alone is never a sign of it.
_Avoid_: Short cycling, toggling

**Load**:
How hard the system needs to work to hold the target, given the weather now or in the forecast.
_Avoid_: Demand

**Effort**:
How hard the equipment is actually running, as a share of the most it can give. It follows the main heat source; **Backup heat** is marked apart. **Load** is what the weather asks for; effort is what the equipment does.
_Avoid_: Output, modulation, capacity

**Call**:
Something a **System** is asked for: heat, cooling, fan, hot water, humidity, drying or fresh air. It lasts from the request until the request is met or withdrawn.
_Avoid_: Demand, request

**Run**:
One stretch of a **System** answering a **Call**, from start until the call ends. Changes of stage, backup heat joining in and defrost are **Steps** inside the run. A fan set to keep running after a call for heat has ended is a separate run.
_Avoid_: Cycle, burst

**Step**:
A part of a **Run** during which the equipment works in one steady way.
_Avoid_: Phase, segment

**Backup heat**:
A heat source that helps or replaces the main one, such as electric strips or a furnace beside a heat pump.
_Avoid_: Auxiliary, emergency heat, second stage

**Draw**:
Hot water being used. It is the **Call** that a tank answers by discharging and a tankless heater by firing.
_Avoid_: Tapping, consumption

**Opening**:
A window or door to the outdoors, open or closed, possibly open on purpose.
_Avoid_: Contact, sensor

**House description**:
What the owner has entered about the house and its equipment, such as rooms, zones, sensors, volume and system size. How a card looks is not part of it.
_Avoid_: Configuration, setup, profile

**Extra**:
A sensor the owner attaches to a **System**, a **Room** or the **House** that the card has no explanation for. It shows its name and value in the details, never comes forward and never leads to an **Improvement**.
_Avoid_: Custom sensor, attribute, other

**Assumed value**:
A typical value used because the owner entered none, such as the house's volume. It is always marked and may describe, but no **Improvement** rests on it. A rough value the owner entered is not assumed.
_Avoid_: Default, guess, fallback

**Owner's note**:
Something the owner tells the card that no sensor can, such as an **Opening** being open on purpose, a changed filter, or an **Improvement** that is not a problem here.
_Avoid_: Mark (that is what a reading carries), dismissal, override

**Main zone**:
The **Zone** whose target decides whether a **Room** is comfortable.
_Avoid_: Primary, default zone

**Known, estimated, unknown**:
The three marks a reading can carry. Unknown never means off, closed or fine.
_Avoid_: Missing, unavailable, inferred

**Gap to target**:
How far the rooms are from the temperature being held, warmer or colder.
_Avoid_: Error, delta, offset

**Air quality**:
How clean the air indoors is, with what is improving or harming it: filter, outdoor air, windows and exhaust fans. **Humidity** is shown separately.
_Avoid_: AQI (that is the outdoor index only)

**Filter pass**:
One house volume of air having gone through the filter. It counts recirculated air, not fresh air from outside.
_Avoid_: Air exchange, air change, turnover

**Life left**:
How much of a **Part** that wears out is still to be used, as a share. The part is due when little is left.
_Avoid_: Health, condition

**UV lamp**:
A **Part** that shines ultraviolet light on the passing air or on the coil. It weakens while it still glows.
_Avoid_: UV light, purifier, air cleaner

**Electrostatic cell**:
A **Part** that charges particles and catches them on metal plates. It is washed, not replaced.
_Avoid_: Electronic air cleaner, filter, ionizer

**Improvement**:
Something the owner could change, detected from the system's own data, such as a burner set too high or a window likely open.
_Avoid_: Alert, tip, recommendation

**Flow picture**:
The drawing of heat moving from where it is made, through what carries it, to where it is used, and out of the house. In a ducted system the air that carries it is drawn going round.
_Avoid_: Diagram, animation, schematic

**Theme**:
The look of the card: colours, type, equipment artwork, backgrounds and motion. It decides how the **Flow picture** is drawn, but never which facts are shown or the order of the card.
_Avoid_: Skin, style

**Layout**:
The arrangement of the card for a given size and purpose, chosen independently of the **Theme**.
_Avoid_: View, mode

**Recirculation**:
Indoor air going round from the equipment to the rooms and back through the filter. Only heat enters and leaves with it, not fresh air.
_Avoid_: Ventilation, air exchange

**Heat exchanger**:
The part where a burner's hot gas gives its heat to the room air or water without mixing with it.
_Avoid_: Burner, radiator

**Working-fluid loop**:
The closed circuit of an air conditioner or heat pump that carries heat between the indoor coil and the outdoor unit. It reverses when a heat pump changes between heating and cooling.
_Avoid_: Coolant loop, refrigerant lines

**Companion integration**:
The optional Home Assistant part that remembers for longer than a card can see. It keeps **Baselines**, the **Best seen** and **Owner's notes**, and finds **Improvements** while no card is open.
_Avoid_: Backend, server, add-on
