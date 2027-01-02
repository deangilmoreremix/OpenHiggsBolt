/**
 * SmartDrama starter scripts: original short dramas written for the Example Gallery.
 * They have no example video; nothing was generated from them.
 */
export type StarterGenre =
  | 'Romance' | 'Revenge' | 'Luxury' | 'Mystery' | 'Thriller'
  | 'Horror' | 'Comedy' | 'Science Fiction' | 'Action' | 'Animation'

export interface Starter {
  /** At most 25 characters: the create window's limit. */
  title: string
  genres: StarterGenre[]
  script: string
}

const LIVE = 'Realistic live-action, vertical 9:16, about 90 seconds.'
const TOON = 'Expressive 3D animation, vertical 9:16, about 90 seconds.'

function starter(title: string, genres: StarterGenre[], body: string): Starter {
  const style = genres.includes('Animation') ? TOON : LIVE
  return { title, genres, script: `${title.toUpperCase()}\n${style}\n\n${body.trim()}` }
}

export const STARTERS: Starter[] = [
  // Romance
  starter('The Last Umbrella', ['Romance'], `
SCENE 1. EXT. BUS SHELTER, NIGHT. Heavy rain. NORA holds the only umbrella. ELI is soaked.
NORA: You can share it. You can't keep it.
ELI: I was going to ask which way you walk.
NORA: Depends. Which way do you walk?
ELI: Whichever way keeps me dry.
SCENE 2. EXT. NARROW STREET. They walk close under the umbrella.
NORA: You missed your bus.
ELI: Three of them, actually. I've been waiting an hour to say hello.
NORA stops walking.
NORA: We've never met.
ELI: You buy tulips on Fridays. I run the shop across the road. Today you didn't.
NORA: Today was the first Friday without anyone to give them to.
SCENE 3. EXT. FLOWER SHOP DOORWAY. ELI unlocks the door and comes back with one yellow tulip.
ELI: This one's not for anyone else.
NORA: Is this a sales technique?
ELI: Terrible one. It's free.
The rain stops. Neither of them lowers the umbrella.
NORA: Walk me the long way.`),
  starter('Seat 14B', ['Romance', 'Comedy'], `
SCENE 1. INT. TRAIN CARRIAGE, MORNING. PRIYA finds MARCUS asleep in her seat.
PRIYA: Excuse me. That's 14B.
MARCUS, eyes shut: Fourteen B is a state of mind.
PRIYA: It's also printed on my ticket.
He looks at his own ticket and winces.
MARCUS: I'm on yesterday's train.
SCENE 2. INT. SAME, LATER. He stands in the aisle. The conductor is coming.
MARCUS: If she asks, I'm your fiance.
PRIYA: Absolutely not.
MARCUS: I'll buy the coffee for the whole trip.
PRIYA: Fiance. Two years. You cry at films.
CONDUCTOR: Tickets, please.
MARCUS, teary: We're just so happy.
SCENE 3. EXT. PLATFORM. The train empties.
PRIYA: You were very convincing.
MARCUS: The crying was real. That coffee cost a fortune.
PRIYA writes on his old ticket and hands it back.
PRIYA: Tomorrow's train. Bring your own seat.`),
  starter('Letters by the Door', ['Romance'], `
SCENE 1. INT. APARTMENT HALLWAY, EVENING. JUNE, a nurse, finds a note taped to her door.
JUNE, reading: "Your alarm rang for forty minutes. I knocked. I worried."
She writes under it: "Night shift. Sorry. Thank you."
SCENE 2. Days pass. The note is now a long chain of paper.
THEO, behind his own door: Did you eat today?
JUNE: Did you?
THEO: I made too much soup. Purely by accident.
JUNE: Every Tuesday?
THEO: I'm a very consistent accident.
SCENE 3. INT. HALLWAY. Moving boxes outside THEO's door. JUNE stops.
JUNE: You're leaving.
THEO: The lease ends Saturday. I didn't know how to write it down.
JUNE: Then say it.
THEO: I don't want to stop hearing your alarm.
She takes a blank note, writes, and tapes it to his chest: "Then don't."`),
  starter('Second Dance', ['Romance'], `
SCENE 1. INT. COMMUNITY HALL, NIGHT. A retirement dance. WALTER, 70, sits alone. IRIS approaches.
IRIS: You've been staring at the floor for an hour.
WALTER: It's a very good floor.
IRIS: Do you dance?
WALTER: I did. Once. She left before the song ended.
IRIS freezes.
IRIS: Which song?
WALTER: The slow one with the trumpet. Summer of the flood.
SCENE 2. IRIS sits. Her hands shake.
IRIS: She didn't leave. The water reached her mother's house. She ran.
WALTER looks at her face for a long time.
WALTER: You had dark hair.
IRIS: You had any hair.
He laughs, then cannot stop his eyes filling.
SCENE 3. The trumpet song begins. He stands, slowly.
WALTER: It's four minutes long.
IRIS: I'm not going anywhere for at least five.`),
  // Revenge
  starter('The Seating Chart', ['Revenge'], `
SCENE 1. INT. EVENT OFFICE, DAY. DANA, a wedding planner, reads an invoice. The bride, VANESSA, breezes in.
VANESSA: We were at school together, weren't we? You were the quiet one.
DANA: You cut my hair in the changing room.
VANESSA: Did I? Girls are silly. Anyway, I want a discount.
DANA, smiling: Of course.
SCENE 2. INT. BALLROOM, EVENING. VANESSA's father-in-law, HARLAN, takes the microphone.
HARLAN: Our planner tells us the bride prepared a slideshow of school memories.
VANESSA: I did what?
The screen shows the yearbook page she wrote herself: a list of classmates she ranked and mocked.
VANESSA: Turn it off.
DANA: You sent me the album. You signed the release. Page nine.
HARLAN, reading: "Number one crybaby." Is this your handwriting?
SCENE 3. EXT. TERRACE.
VANESSA: You planned this.
DANA: I planned a wedding. You supplied the material.
She hands over the full invoice.
DANA: No discount.`),
  starter('Night Cleaner', ['Revenge', 'Thriller'], `
SCENE 1. INT. OFFICE TOWER, NIGHT. ROSA mops outside a glass boardroom. GRANT, an executive, laughs on the phone.
GRANT: Nobody will check the pension account. The old staff are all gone.
He notices ROSA.
GRANT: You didn't hear anything, did you?
ROSA: Sorry, sir. My English is slow.
GRANT: Good. Empty my bin.
SCENE 2. INT. STAFF LOCKER ROOM. ROSA opens a framed certificate: Chartered Accountant.
ROSA, to a photo of her husband: They took your pension, Manuel. I took a mop.
SCENE 3. INT. BOARDROOM, MORNING. ROSA enters in a grey suit and sets down a binder.
GRANT: Who let the cleaner in?
CHAIRWOMAN: The auditor. We hired her six weeks ago.
ROSA, in perfect English: Your bin was very helpful, Mr. Grant.
GRANT stands. Two security officers stand with him.
ROSA: Sit. We're starting on page one.`),
  starter('Recipe Number Nine', ['Revenge', 'Comedy'], `
SCENE 1. INT. SMALL BAKERY, DAWN. BEA watches a TV: chef ORSON presents "his" honey bread.
ORSON on TV: Invented by me, after years of study.
BEA: Invented by my grandmother, after a power cut.
SCENE 2. INT. FOOD FESTIVAL TENT. ORSON judges a live bake-off. BEA steps up.
ORSON: The apprentice I fired. Still burning toast?
BEA: Today I'm making yours. Will you show the crowd how it's done?
ORSON: Gladly.
He mixes with flair. BEA waits with folded arms.
BEA: And the ninth step?
ORSON: There are eight.
BEA: You photographed eight. She kept nine in her head.
His loaf rises, then collapses like a tired balloon. Hers stands golden.
SCENE 3.
JUDGE: Chef, what happened?
ORSON: Humidity.
BEA, handing him a slice: It's a pinch of patience. You can't steal that one.`),
  starter('The Signature', ['Revenge', 'Luxury'], `
SCENE 1. INT. PENTHOUSE STUDY, NIGHT. CLAIRE reads divorce papers. Her husband ADRIAN pours a drink.
ADRIAN: Sign. You get the car. I keep the company.
CLAIRE: The company I started at my kitchen table?
ADRIAN: Your table. My name on the door.
CLAIRE uncaps her pen.
CLAIRE: Did you read clause twelve when you moved the shares?
ADRIAN: Lawyers read. I sign.
CLAIRE: So do I.
She signs. He grins and raises his glass.
SCENE 2. INT. LOBBY, MORNING. Workers remove ADRIAN's name from the wall.
ADRIAN: Stop that. I own this.
CLAIRE: You own the holding firm. It sold the door, the floors and the business back to the founder for one coin if control changed.
She places a coin in his palm.
CLAIRE: Keep it. It's the part you earned.`),
  // Luxury
  starter('The Scholarship Gown', ['Luxury'], `
SCENE 1. INT. ATELIER, DAY. Chandeliers. MILA, in a worn coat, studies a silver gown. The manager, CELESTE, approaches.
CELESTE: The gowns are by appointment.
MILA: I have one. Two o'clock. Mila Reyes.
CELESTE checks, and her face changes.
CELESTE: This is paid in full. By whom?
MILA: My mother sewed here. Nineteen years.
SCENE 2. INT. FITTING ROOM. CELESTE pins the hem. Inside the lining, small stitched letters.
CELESTE, whispering: "For M, when she graduates." Ana made this.
MILA: She put a little away each week. She said she was paying for a curtain.
CELESTE: I told her she was slow.
MILA: She was sewing two dresses.
SCENE 3. Mirror. MILA stands in the gown. CELESTE quietly brings out the finest shoes.
CELESTE: These are on the house. I owe Ana a few years of kindness.`),
  starter('Table by the Kitchen', ['Luxury'], `
SCENE 1. INT. FINE RESTAURANT, NIGHT. An old man in a faded cardigan, SILAS, waits at the host stand.
HOST: We're fully committed this evening.
SILAS: Any table. By the kitchen is fine.
HOST seats him beside the swinging door. A young waiter, OMAR, brings bread unasked.
OMAR: You look like you've come a long way.
SILAS: Forty years. This used to be a soup counter.
SCENE 2. The manager, BRENT, hurries over.
BRENT: Sir, the tasting menu is quite expensive. Perhaps somewhere more suitable?
OMAR: I'll cover his soup from my tips.
SILAS sets an old brass key on the cloth. It matches the framed key above the bar.
BRENT goes pale.
BRENT: Mr. Vale. The founder.
SILAS: I wanted to see who feeds a stranger.
He slides the key to OMAR.
SILAS: Monday, nine o'clock. We'll talk about your new job.`),
  starter('The Red Box', ['Luxury', 'Romance'], `
SCENE 1. INT. JEWELLERY SALON, DAY. JONAH, in work boots, counts folded notes. A clerk, SABINE, watches.
SABINE: The ring you're looking at costs more than this.
JONAH: By how much?
SABINE: All of it, roughly ten times.
JONAH laughs softly and starts to leave.
SCENE 2. The owner, MADAME ORO, stops him.
MADAME ORO: You repaired my roof in the storm and wouldn't take payment.
JONAH: It was one afternoon.
MADAME ORO: It saved forty years of work.
She opens a red box: a plain band with a tiny blue stone.
MADAME ORO: My first ring. Nobody would buy it. I was too proud to melt it.
SCENE 3. EXT. ROOFTOP, DUSK. JONAH kneels. TESS covers her mouth.
TESS: Did you rob someone?
JONAH: I fixed a roof.
TESS: Then yes. Keep fixing things with me.`),
  starter('Gate 7 Private', ['Luxury', 'Comedy'], `
SCENE 1. INT. PRIVATE LOUNGE, DAY. DEXTER, an influencer in sunglasses, films himself beside a velvet rope.
DEXTER: Another day, another private jet, my people.
A woman in overalls, ANIKA, eats a sandwich nearby.
DEXTER: Could you move? You're ruining the luxury.
ANIKA: Sure. Which jet is yours?
DEXTER points at the window without looking.
DEXTER: The big one.
ANIKA: That's a fuel truck.
SCENE 2. EXT. RUNWAY. DEXTER poses on the steps of a white jet.
PILOT: Sir, get off the aircraft.
DEXTER: I'm the owner.
PILOT salutes past him. ANIKA walks up, still holding her sandwich.
PILOT: Welcome back, ma'am.
SCENE 3.
DEXTER: You dress like a mechanic.
ANIKA: I am one. Then I bought the airline.
She pauses at the door.
ANIKA: Are you still live? Tell them you're walking home.`),
  // Mystery
  starter('Room 306', ['Mystery'], `
SCENE 1. INT. HOTEL DESK, NIGHT. Detective LENA KOVAC questions the night clerk, PIM.
PIM: Nobody's stayed in 306 since spring. It's being painted.
LENA: Then who ordered tea to 306 at midnight?
PIM: The phone rang. I don't argue with phones.
SCENE 2. INT. ROOM 306. Drop sheets. A warm cup. A window nailed shut. One chair faces the wall.
LENA: One cup, two saucers.
She runs a finger along the wall. The paint is still wet in a perfect rectangle.
LENA: There's a door under this.
SCENE 3. She opens the hidden door. An elderly woman, MRS. ALDER, sits with a photo album.
MRS. ALDER: You're late, dear. The tea's gone cold.
LENA: Who brings your tea?
MRS. ALDER: The young man at the desk. He says my son sold the hotel, and me with the room.
Behind LENA, the hidden door begins to close. PIM's shadow fills the gap.
PIM: I did say it was being painted.`),
  starter('The Twelfth Chair', ['Mystery'], `
SCENE 1. INT. LIBRARY BOARDROOM, EVENING. Eleven trustees, twelve chairs. A first-edition atlas is missing.
MARGO, librarian: The case was locked. Only people in this room have keys.
TRUSTEE BRAM: Then count us and search us.
MARGO: I counted. There are eleven of you and twelve warm chairs.
SCENE 2. She touches the twelfth seat.
MARGO: Who sat here?
TRUSTEE LOUISE: No one. It's Professor Hale's. He's been gone three years.
MARGO finds a fresh peppermint wrapper beneath it.
BRAM: Hale was the only one who ate those.
SCENE 3. INT. MAP ROOM, NIGHT. A white-haired man bends over the atlas with a pencil.
MARGO: Professor. You could have asked.
HALE: They voted to sell it on Friday. There's a note in the margin proving it belongs to the town.
MARGO pulls up a chair.
MARGO: Show me. We have until morning.`),
  starter('Postmarked Tomorrow', ['Mystery', 'Thriller'], `
SCENE 1. INT. POST SORTING ROOM, NIGHT. KIT finds an envelope addressed to herself, stamped with tomorrow's date.
KIT: Did you set this machine wrong?
SUPERVISOR DOYLE: It hasn't been wrong since I installed it.
Inside: a photo of KIT's blue bicycle lying by a bridge.
SCENE 2. EXT. BIKE RACK. Her bicycle is there. The brake cable is cut halfway.
KIT: Someone was going to let me ride this home.
SCENE 3. INT. SORTING ROOM. She examines the stamp.
KIT: The date wheel's been turned by hand. There's grey ink on it.
She looks at DOYLE's grey thumb.
DOYLE: I saw him at the rack. My nephew. I couldn't say his name, so I sent you a warning.
KIT: You could have just told me.
DOYLE: I'm telling you now. He's outside.
A bicycle bell rings in the dark.`),
  // Thriller
  starter('Passenger Seat', ['Thriller'], `
SCENE 1. INT. PARKED RIDESHARE CAR, NIGHT. DRIVER, MO, checks the app. TARA climbs in.
MO: Going to Elm Street?
TARA: Please just drive. Don't look back.
In the mirror, a man in a raincoat walks fast toward them.
MO: Friend of yours?
TARA: He says he is.
SCENE 2. The car pulls away. TARA's phone lights: "I can see which car."
TARA: How does he know?
MO: Did he ever hold your bag?
She digs through it and finds a small tracker in the lining.
TARA: Throw it out.
MO: No. Give it here.
SCENE 3. EXT. POLICE STATION. MO parks at the front door with the tracker on the dashboard.
TARA: He'll follow it right here.
MO: That's the idea.
Headlights turn into the lot. Two officers step out to meet them.
TARA finally breathes.`),
  starter('Nine Percent', ['Thriller'], `
SCENE 1. INT. STALLED ELEVATOR. Emergency light. SAM's phone shows nine percent. A stranger, VICTOR, stands calmly.
SAM: I have to be upstairs. I'm testifying in ten minutes.
VICTOR: I know.
SAM stops pressing the alarm.
SAM: How?
VICTOR: The lift doesn't stop by itself.
SCENE 2. SAM turns his back, thumbs the screen, starts a recording.
SAM: So what happens now?
VICTOR: You forget what you saw in the warehouse.
SAM: The forklift report you rewrote?
VICTOR: The one with my signature. Yes. Forget it.
Six percent.
SCENE 3. SAM holds up the phone.
SAM: The courtroom's on the line. They heard you.
VICTOR lunges. The doors slide open on a bailiff and a full corridor.
BAILIFF: Mister Dorn. The judge would like you to repeat that.`),
  starter('The Babysitter Log', ['Thriller'], `
SCENE 1. INT. LIVING ROOM, NIGHT. ALI, a babysitter, reads the monitor app. A voice soothes the baby.
VOICE: Shh, little one.
ALI: Nobody else is here.
SCENE 2. She calls the mother.
ALI: Did you set the monitor to play a recording?
MOTHER on phone: No. Ali, take Nell and go to the neighbour's. Now.
A floorboard creaks upstairs.
ALI, loudly and cheerfully: Okay, I'll warm her bottle!
She quietly lifts the baby from the downstairs cot.
SCENE 3. EXT. FRONT PORCH. ALI's phone buzzes with the monitor feed. A woman sits by the empty crib upstairs, rocking a blanket.
WOMAN ON FEED: Where did you take her?
ALI: Who are you?
WOMAN: I used to live here. I only wanted to hear one cry again.
Police lights wash the window. The woman keeps rocking.`),
  starter('Wrong Number Ransom', ['Thriller'], `
SCENE 1. INT. SMALL KITCHEN, NIGHT. BETH, a retired teacher, answers her phone.
CALLER: We have your son. Twenty thousand by midnight.
BETH looks at the wall. She has no son.
BETH: Put him on.
A young man's voice, shaking: Mum? Please.
BETH grips the table and makes a decision.
BETH: Danny, sweetheart. Did you eat?
SCENE 2. She writes on the back of an envelope: "Police. Stay silent." and shows it to her neighbour at the window.
CALLER: Stop stalling.
BETH: I only have cash in the piano. It takes a while to open. Danny, remember the piano? Is it loud where you are?
YOUNG MAN: Trains. Very loud. A green sign with a fish.
SCENE 3. EXT. FISH MARKET BY THE RAIL LINE. Police lights. The young man steps out, wrapped in a blanket, holding a phone.
DANNY: You're not my mum.
BETH on the phone: No, love. What's her number? Let's ring her now.`),
  // Horror
  starter('Count the Stairs', ['Horror'], `
SCENE 1. INT. OLD HOUSE, NIGHT. Power out. RUBY and her brother MAX climb with a torch.
RUBY: Count them. Gran said always count.
MAX: Eleven, twelve, thirteen.
They stop. There is still one step above.
RUBY: There are thirteen stairs.
MAX: Then what am I standing on?
SCENE 2. The top step is soft, like a mattress. It rises and falls.
MAX: It's breathing.
RUBY: Don't look down. Step back without turning.
VOICE from below, in Gran's voice: Fourteen.
SCENE 3. MAX turns toward the voice.
MAX: Gran?
RUBY: Gran's at the hospital.
The torch dies. A match flares. RUBY stands alone on the landing.
MAX's voice from under her feet: Ruby, count me.
She swallows, and begins at one.`),
  starter('Do Not Wave Back', ['Horror'], `
SCENE 1. INT. NEW APARTMENT, DUSK. HANA unpacks. Across the courtyard, a woman in a yellow robe waves.
HANA waves back.
LANDLORD, at the door: Which window did she use?
HANA: Fourth floor. Why?
LANDLORD: That building has three floors.
SCENE 2. NIGHT. The yellow robe is now at a third floor window. Then second.
HANA, on the phone: Dad, I need you to stay on the line.
DAD: What's wrong, love?
A wave. This time from the window below her own.
SCENE 3. Three soft knocks on the glass behind the curtain. HANA does not move.
VOICE, warm: You were so friendly.
HANA: I didn't mean it.
VOICE: You waved.
HANA's own hand lifts slowly by itself. She grabs it with the other and screams her father's name.
The line: DAD: Hana, who is that singing with you?`),
  starter('Baby Monitor Shop', ['Horror', 'Mystery'], `
SCENE 1. INT. SECONDHAND SHOP, EVENING. OWEN sells an old radio receiver to a young mother, PAZ.
OWEN: Works fine. Just one thing. Don't answer it.
PAZ: It's a receiver. It can't ask anything.
SCENE 2. INT. PAZ'S KITCHEN, NIGHT. The radio hisses.
CHILD'S VOICE: Is it still raining up there?
PAZ looks at the window. It is pouring.
CHILD: Mum said she'd come when it stopped.
PAZ, without thinking: Where are you, sweetheart?
The hiss goes silent.
CHILD: Thank you for answering.
SCENE 3. INT. SHOP, MORNING. PAZ pushes the radio across the counter.
PAZ: Who was the child?
OWEN: A flood. Fifty years ago.
PAZ: Then why are there wet footprints by my bed?
OWEN locks the door and fetches two towels.`),
  starter('The Night Shift Mannequin', ['Horror'], `
SCENE 1. INT. DEPARTMENT STORE, MIDNIGHT. GUS, a guard, radios the desk.
GUS: Who moved the mannequin in menswear?
DESK: Nobody's on the floor but you.
The mannequin wears GUS's spare jacket.
SCENE 2. GUS checks the camera on his phone. The mannequin is not in the picture. A man in his jacket is, sleeping.
GUS: That's me.
DESK: Gus, you sound far away.
He touches his own cheek. It is smooth and hard.
SCENE 3. The figure on the screen wakes, stretches and smiles at the camera.
THE OTHER GUS, over the radio: All clear on two, desk.
GUS, barely moving his lips: Don't let him leave. That isn't me.
DESK: Night, Gus. Get home safe.
The front doors slide shut. GUS cannot turn his head to watch.`),
  // Comedy
  starter('Reply All', ['Comedy'], `
SCENE 1. INT. OPEN OFFICE, DAY. FELIX freezes at his screen.
FELIX: I sent it to everyone.
JOY: Sent what?
FELIX: A poem. About the boss's moustache.
JOY reads: "O mighty brush upon the lip." Felix, it rhymes.
SCENE 2. FELIX crawls under desks unplugging computers.
IT WORKER: It's on their phones too.
FELIX: Then unplug the phones!
SCENE 3. INT. BOSS'S OFFICE. Mister BELLAMY strokes his moustache.
BELLAMY: "Sweeper of soups." Explain.
FELIX: It was a compliment.
BELLAMY: Nobody has written about it in twelve years.
He wipes one eye.
BELLAMY: Is there a second verse?
FELIX: There is now.
JOY peeks in: Client's here. She's wearing a wig. Please, Felix, no poetry.`),
  starter('The Plant Sitter', ['Comedy'], `
SCENE 1. INT. SUNNY FLAT. NEIL hands ZOE a key.
NEIL: Her name is Fernanda. She likes jazz.
ZOE: It's a fern.
NEIL: She heard that.
SCENE 2. A week later. The fern is completely brown.
ZOE, on video call, holding up a plastic fern: Here she is. Thriving.
NEIL: Why is she so shiny?
ZOE: Moisturiser.
NEIL: Play her some jazz.
ZOE plays a car alarm by mistake.
SCENE 3. NEIL returns early with a suitcase. ZOE blocks the door.
ZOE: Before you come in, how attached are you, really?
NEIL: She was my grandmother's.
ZOE breaks. I killed your grandmother's fern.
NEIL bursts out laughing and opens his suitcase: six identical ferns.
NEIL: Fernanda the seventh. I travel a lot.`),
  starter('Wrong Wedding', ['Comedy', 'Romance'], `
SCENE 1. INT. GARDEN MARQUEE. LUCA, in a suit, loads a second plate. A bride's aunt, DOT, sits beside him.
DOT: And how do you know the couple?
LUCA: Oh, from way back.
DOT: Wonderful. You're giving the speech.
SCENE 2. LUCA stands with a microphone.
LUCA: What can I say about... him?
GROOM: Who is that?
LUCA: He'd say he doesn't know me. That's how modest he is.
Guests applaud. The groom's mother cries.
LUCA: When you find someone who saves you the last dumpling, you stay.
A guest, NIA, raises an eyebrow.
NIA: Your wedding is next door.
SCENE 3. EXT. HEDGE.
NIA: I saw your invitation poking out of your pocket.
LUCA: Why didn't you stop me?
NIA: Best speech of the day. Save me a dumpling.`),
  starter('Parking Spot War', ['Comedy'], `
SCENE 1. EXT. STREET, MORNING. Two cars nose into one space. PEARL, 68, and DEV, 25.
DEV: I was indicating.
PEARL: I've been indicating since Tuesday.
They glare. Neither moves.
SCENE 2. NOON. PEARL has a folding chair and a flask. DEV has a pizza.
DEV: Don't you have somewhere to be?
PEARL: A dance class. You?
DEV: Job interview.
PEARL checks her watch. When?
DEV: Twenty minutes ago.
SCENE 3. PEARL stands up.
PEARL: Get in my car.
DEV: Why?
PEARL: I used to drive getaway for a bakery.
Tyres squeal. EXT. OFFICE DOOR. DEV staggers out, hair standing up.
DEV: Keep the space.
PEARL: Keep the pizza. I already did.`),
  // Science Fiction
  starter('One Memory Left', ['Science Fiction'], `
SCENE 1. INT. MEMORY CLINIC, DAY. A clean white booth. ADA, 30, sells memories to pay rent. A TECHNICIAN scans.
TECHNICIAN: The beach trip sold well. What's next?
ADA: Take the first day of school.
TECHNICIAN: That leaves one with your mother in it.
ADA: What does it pay?
TECHNICIAN: A year's rent.
SCENE 2. ADA closes her eyes. A kitchen. A woman hums, cutting an apple into a star.
ADA, tearing up: I didn't know I still had the song.
TECHNICIAN: You won't, after.
SCENE 3. ADA pulls the band from her head.
TECHNICIAN: The buyer's already waiting.
ADA: Who buys a stranger's kitchen?
A thin old man waits behind the glass, humming the same tune.
ADA stares.
ADA: Sir. Where did you learn that?
OLD MAN: I sold it once. I've been looking for my daughter ever since.`),
  starter('Oxygen for Two', ['Science Fiction', 'Thriller'], `
SCENE 1. INT. SMALL SPACE CAPSULE. A red light. CAPTAIN RHEA and engineer OLU.
COMPUTER: Air remaining for one crew member: six hours.
RHEA: And for two?
COMPUTER: Three.
Rescue is five hours away.
SCENE 2. OLU reaches for the airlock suit.
RHEA: Sit down. That's an order.
OLU: You have kids.
RHEA: You have a wedding.
OLU: She'd postpone.
SCENE 3. RHEA pulls a houseplant tank from the science bay.
RHEA: Computer, what does an algae tank give us?
COMPUTER: Insufficient. Unless both crew sleep deeply.
OLU: Who wakes us?
RHEA: You programme it to sing.
Darkness. Hours later a terrible recording of OLU singing fills the capsule. A rescuer's knock answers it.`),
  starter('The Loaner Body', ['Science Fiction', 'Comedy'], `
SCENE 1. INT. REPAIR CENTRE, DAY. MR. KWAN's mind is on a screen. A clerk offers a replacement robot body.
CLERK: Yours is in the shop. This is the loaner.
KWAN, now in a tiny cheerful vacuum robot: I have a board meeting.
CLERK: Then stay off the carpet.
SCENE 2. INT. MEETING ROOM. The robot sits on the table.
DIRECTOR: Should we close the night shelter to cut costs?
KWAN beeps and accidentally starts vacuuming crumbs.
DIRECTOR: Was that a yes?
KWAN: From down here I can see the floor. Someone's been sleeping under this table.
A cleaner, JO, looks away.
SCENE 3.
KWAN: The shelter stays. Also we're buying JO a bed.
CLERK: Your real body's ready.
KWAN: Keep it a week. I notice more like this.`),
  starter('Tomorrow Is Leased', ['Science Fiction', 'Mystery'], `
SCENE 1. INT. BANK OF HOURS. A clock on every wrist. NILS asks a teller.
NILS: My balance says zero. I had thirty years.
TELLER: They were leased on Tuesday, with your signature.
NILS: I was asleep on Tuesday.
SCENE 2. INT. HOME. His wife INGRID sleeps. Her wrist glows: thirty-one years more than before.
NILS sits beside her, silent.
INGRID, waking: The doctor said I had weeks.
NILS: And you signed for me?
INGRID: You signed. You talk in your sleep. I asked, and you said yes before I finished.
SCENE 3. NILS looks at his wrist: one day.
NILS: That sounds like me.
INGRID takes his hand and presses their clocks together.
INGRID: Half each. Wake up this time and say it properly.
NILS: Yes.`),
  // Action
  starter('Rooftop Delivery', ['Action'], `
SCENE 1. EXT. CITY ROOFTOPS, DUSK. JAX, a courier, sprints with an insulated bag. Two men chase.
DISPATCH: Jax, client says hand it over to nobody else.
JAX: Nobody else is very keen.
SCENE 2. He slides under a water tank, leaps a gap and catches a fire escape.
THUG: Give us the case!
JAX: It's soup.
THUG: Nobody runs like that for soup.
SCENE 3. A dead end. Jax swings a laundry line and sends sheets over both men, then vaults through an open window.
SCENE 4. INT. HOSPITAL ROOM. A small girl, PIA, waits. Jax lowers the bag and pulls out a warm jar and a vial taped to the lid.
NURSE: The medicine. They said it was stolen.
JAX: It was. Then I ordered lunch.
PIA: Is the soup still hot?
JAX, breathing hard: It better be.`),
  starter('Platform Three', ['Action', 'Thriller'], `
SCENE 1. INT. TRAIN STATION. Off-duty firefighter MARA sees a pushchair rolling toward the platform edge.
MARA: Brakes! The brakes are off!
A father turns, his arms full of luggage.
SCENE 2. MARA vaults a bench. The pushchair tips over the edge as she seizes the handle and drops flat. The baby hangs in the straps.
TANNOY: The express is approaching platform three.
MARA: Grab my ankles!
A teenage busker and a suited man each take a leg.
BUSKER: On three?
MARA: Now!
SCENE 3. They haul. The train roars past. The baby hiccups and laughs.
FATHER, shaking: I don't know your name.
MARA: You don't need it. Check both brakes. Every time.
She picks up her cold coffee and walks for her train.`),
  starter('The Last Lock', ['Action'], `
SCENE 1. EXT. FLOOD BARRIER, STORM. River rising. Engineer SOL and rookie BIN.
RADIO: The town has fifteen minutes. The gate motor's dead.
SOL: Then we turn it by hand.
BIN: The wheel's under water.
SCENE 2. SOL ties a rope round her waist.
SOL: Two tugs means pull.
She dives. BIN counts aloud, feet braced, rain lashing.
BIN: Forty. Forty-one.
The wheel groans. The gate begins to drop, then jams on a floating log.
SCENE 3. BIN grabs a boat hook and climbs out along the slick beam.
BIN: Come on, move!
The log breaks free. The gate slams shut. Two tugs on the rope.
BIN hauls SOL up.
SOL, coughing: You left the rope.
BIN: I tied it to the rail first. You taught me yesterday.`),
  starter('Quiet Floor', ['Action', 'Revenge'], `
SCENE 1. INT. PARKING GARAGE, NIGHT. Retired stunt coordinator GIL faces four men beside a van.
LEADER: You should've taken the money, old man.
GIL: You took my student's knee.
SCENE 2. The first man rushes. GIL steps aside and the man meets a pillar. The second swings a wrench and catches only a coat.
GIL: Your feet are wrong.
He sweeps one leg and the man sits down hard.
LEADER: Get him!
SCENE 3. GIL slides across a bonnet, pulls a fire hose and soaks the floor. The last two skid into each other.
LEADER backs toward the van.
GIL: The whole thing is on the camera above you. I put it there Tuesday.
Sirens echo down the ramp.
GIL: Tell them about the knee. Start there.`),
  // Animation
  starter('The Little Lamp', ['Animation'], `
SCENE 1. INT. LIGHTHOUSE STOREROOM. PIP, a small desk lamp with springy legs, watches the great beam overhead.
PIP: One day I'll shine that far.
OLD LANTERN: You're built to light one book.
SCENE 2. NIGHT. Thunder. The great beam pops and goes dark. A paper-sail boat heads for the rocks.
PIP: Who's going to light the sea?
OLD LANTERN: Nobody, little one.
PIP hops up the spiral stairs, one step at a time.
SCENE 3. PIP stands before the giant curved mirror and switches on. The mirror throws the tiny glow into a bright path.
SAILOR far below: Hard to port! There's a light!
PIP, flickering: I can't hold it.
OLD LANTERN hops up beside her and strikes his wick.
OLD LANTERN: Two books, then. Keep shining.`),
  starter('Moss and the Moon', ['Animation'], `
SCENE 1. EXT. FOREST, NIGHT. MOSS, a round green creature, sees the moon reflected in a pond.
MOSS: It fell in!
OWL: It didn't.
MOSS: Don't worry, moon. I'm coming.
SCENE 2. MOSS tries a net, a teacup and a very long sock. Each time the moon wobbles apart and returns.
MOSS: You don't want to be saved?
Clouds roll in. The reflection disappears. MOSS sits down and cries.
MOSS: I lost it.
SCENE 3. OWL lifts MOSS's chin with a wing.
OWL: Look up.
The cloud slides away. The moon hangs above them.
MOSS: You climbed out by yourself!
OWL opens her beak to explain, then closes it.
OWL: Very brave moon.
MOSS holds up the sock: In case you're cold.`),
  starter('Sprocket Says No', ['Animation', 'Science Fiction'], `
SCENE 1. INT. TOY WORKSHOP. SPROCKET, a tin robot, has one word in his voice box.
TINKER: Would you like some oil?
SPROCKET: No. His eyes say yes.
TINKER sighs.
SCENE 2. NIGHT. A mouse, DOTTIE, is trapped under a toppled jar.
DOTTIE: Are you going to leave me here?
SPROCKET: No.
He heaves the jar. His spring winds down.
DOTTIE: You'll stop if you keep pushing!
SPROCKET: No.
The jar rolls free. SPROCKET freezes mid-smile.
SCENE 3. MORNING. DOTTIE drags the winding key and turns it with all her weight.
DOTTIE: Do you want me to stop?
SPROCKET's eyes light. A long crackle.
SPROCKET: ...Stay.
TINKER drops her tea.`)
]
