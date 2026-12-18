/**
 * Common given names, for spotting a picture labelled only with a person's name ("darren", "bob-reynold",
 * "David-q"). Sites often name customer and staff headshots this way, and the capture can file them as
 * work or product photos, so without this the people policy (upstream 0.3, D1/D2) misses them.
 */
const NAMES = `
aaron abby abigail adam adrian aiden alan albert alex alexa alexander alexis alfred alice alicia alison allen alyssa amanda amber amelia amy ana andre andrea andrew andy angela angie anita ann anna anne annie anthony antonio april ariana arthur ashley audrey austin ava
barbara barry ben benjamin bernard beth betty beverly bill billy blake bob bobby bonnie brad bradley brandon brenda brett brian brittany brooke bruce bryan
caleb cameron carl carla carlos carmen carol caroline carrie casey catherine chad charles charlie charlotte chelsea cheryl chloe chris christian christina christine christopher cindy claire clara colin connor craig crystal curtis cynthia
dale dan dana daniel danielle danny darren darryl dave david dawn dean deborah debra denise dennis derek diana diane diego dominic don donald donna doris dorothy doug douglas dylan
ed eddie edgar edith edward edwin elena eli elijah elizabeth ella ellen emily emma eric erica erik erin ethan eugene eva evan evelyn
felix fernando frances francis francisco frank fred gabriel gail gary gavin george gerald gina glen glenn gloria grace greg gregory hailey hannah harold harry heather heidi helen henry holly howard hugo
ian irene isaac isabel isabella ivan jack jackie jacob jacqueline jake james jamie jane janet janice jared jasmine jason javier jay jean jeff jeffrey jen jenna jennifer jenny jeremy jerry jesse jessica jesus jill jim jimmy joan joanne joe joel john johnny jon jonathan jordan jorge jose joseph josh joshua joy juan judith judy julia julian julie julio justin
karen kate katherine kathleen kathy katie kayla keith kelly ken kendra kenneth kevin kim kimberly kristen kurt kyle
larry laura lauren leah lee leo leon leslie liam lily linda lisa logan lori louis lucas lucy luis luke lynn
madison manuel marc marcus margaret maria marie marilyn mario mark marsha martha martin marvin mary mason matt matthew maureen max megan melanie melissa mia micah michael michelle miguel mike mila miles molly monica morgan
nancy natalie nathan nathaniel neil nicholas nick nicole noah nora norma oliver olivia omar oscar owen
pamela pat patricia patrick paul paula pedro peggy peter phil philip phillip rachel ralph ramon randy ray raymond rebecca regina rick ricky rita rob robert roberto robin rod rodney roger ron ronald rosa rose roy ruby russell ruth ryan
sabrina sally sam samantha samuel sandra sara sarah scott sean sergio seth shane shannon sharon shawn sheila shirley sophia sophie stacy stanley stephanie stephen steve steven sue susan sydney
tammy tara taylor ted teresa terry theresa thomas tiffany tim timothy tina todd tom tommy tony tracy travis trevor troy tyler valerie vanessa veronica vicki victor victoria vincent virginia
walter wayne wendy william willie xavier yolanda zach zachary zoe
`;

const GIVEN = new Set(NAMES.split(/\s+/).filter(Boolean));

/**
 * True when a label is a person's name and nothing else: a given name, optionally followed by one more
 * name and a one-letter suffix ("darren", "bob-reynold", "David-q", "Jane Smith"). Labels that also say
 * what the picture shows ("David's office", "Help Desk Support", "mario-kart-banner") are not names.
 */
export function isNameLabel(label: string): boolean {
  const words = label.trim().split(/[\s_-]+/).filter(Boolean);
  if (!words.length || words.length > 3 || !words.every((w) => /^[a-z]+$/i.test(w))) return false;
  if (!GIVEN.has(words[0].toLowerCase())) return false;
  const rest = words.slice(1);
  // After the given name: at most one surname, and at most one single-letter tag ("David-q", "Jane-Smith-2" is not).
  return rest.filter((w) => w.length > 1).length <= 1 && rest.filter((w) => w.length === 1).length <= 1;
}
