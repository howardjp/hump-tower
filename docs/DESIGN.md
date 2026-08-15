# Queen City Yard — Design Notes

## North star

The player should feel that a room-sized machine is translating small human decisions into large physical consequences.

The fantasy is **tower operator**, not locomotive engineer and not spectator. Every useful game element therefore needs to reach the player through the console: an inbound card, a route lamp, an analog prediction, a changing track circuit, a relay sound, or the violence of a coupling heard through the glass.

## The arcade loop

1. Read the first card in the inbound consist.
2. Find its destination in the shuffled block plan.
3. Line the corresponding classification track before the car crests.
4. Read weight and rolling condition, then account for weather and track occupancy.
5. Set retarder pressure while the car is crossing the jaws.
6. Prepare the next route while the previous car is still descending.
7. Hear and score the coupling.

At a steady hump rate this is readable. At rush rate, the stages overlap and the console becomes an attention-allocation game.

## Good ideas promoted

### The route latches

The switch selection belongs to the cut that crosses the crest. This creates pipelining: the operator can be braking one car, watching another enter the ladder, and lining a third. A route that could be corrected at any time would erase most of that depth.

### The retarder is live

Retarder pressure is not a value entered on a form and baked into the car. It acts on whatever is between the jaws. Cars with different masses can overlap the retarder at high hump rates, creating genuine compromises.

### The gauge predicts; it does not decide

The impact gauge numerically projects the present physics state under the assumption that the operator holds the current notch. It preserves the satisfaction of instrument flying while letting the player learn the system rather than guess blindly.

### Track fullness changes the shot

Standing cars shorten the distance available for the next cut. A setting that made a beautiful coupling into an empty track can produce a rough hit when that block is nearly ready to depart.

### Every shift remaps the bowl

The eight destinations are assigned to different track numbers for every seed. This prevents the task from collapsing into fixed key associations and keeps the block-plan panel relevant.

### Failure degrades a career, not a body count

The resource is yardmaster confidence. Bad operation produces rough handling, lost time, dirty blocks, trim-crew work, and eventual relief from the tower. The tone stays industrial and tense without turning railroad workers into disposable spectacle.

## Ideas rejected

### A conventional overhead train game

Rejected because it makes the control room cosmetic. The illuminated diagram is intentionally schematic; it shows only information an operator can use.

### Clicking the destination printed on the car

Rejected because it becomes label matching. The player must translate the cut card through a shift-specific block plan while managing motion already underway.

### A single car at a time

Rejected because it removes the defining pressure of a hump operation. Throughput settings must allow the route, retarder, and coupling stages to overlap.

### Photorealistic rolling stock

Rejected because detail would fight the scale and the tower fantasy. Cars are compact vector tokens with enough type, length, color, number, and condition information to carry gameplay.

### A finite campaign as the first mode

Rejected because mastery is systemic. The seeded endless shift provides a cleaner foundation for daily challenges, scenarios, and career structure later.

## Simulation contract

- The model is deterministic for a given seed and input sequence.
- Frame rate cannot change results; long frames are subdivided into bounded simulation steps.
- Presentation code cannot choose outcomes.
- Derived instruments use the same physical constants as the simulation.
- Exceptional cars modify visible inputs before they modify hidden probability.

## Future candidates

These should be judged against the north star before implementation:

- two independently controlled retarder groups;
- yardmaster voice traffic generated from actual state;
- saved seed replays and ghost shifts;
- authored emergencies that alter the console rather than leave it;
- a daily fixed-seed tower board;
- alternative historical console skins that preserve instrument placement;
- a block-plan editor for custom operating puzzles.
