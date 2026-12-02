import type { Course, DrawBias, GoingIndex } from "../schema";

/**
 * Course character in use (DESIGN.md §4, COURSE-NOTES.md): the ratings the
 * engine reads and the words the player reads. Shared by the app, the
 * harness and later the media layer, so a course always reads the same way.
 */

/** Stiffness for the going on the day. Haydock is a 2 on good and a 4 on soft. */
export function effectiveStiffness(course: Course, going: GoingIndex): number {
  const soft = course.stiffness_soft;
  if (soft === undefined || soft === course.stiffness) return course.stiffness;
  if (going <= 4) return course.stiffness;
  if (going >= 6) return soft;
  return (course.stiffness + soft) / 2;
}

/** The draw bias that applies over a distance, honouring a soft-ground condition. */
export function drawBiasFor(
  course: Course,
  distance_f: number,
  going?: GoingIndex,
): DrawBias | undefined {
  return course.draw_bias.find(
    (b) =>
      distance_f >= b.distance_f[0] &&
      distance_f <= b.distance_f[1] &&
      (b.condition !== "soft" || going === undefined || going >= 5),
  );
}

const STIFFNESS = [
  "",
  "a speed track",
  "fairly sharp",
  "a fair test",
  "a stiff track",
  "a stamina test",
];
const TIGHTNESS = [
  "",
  "wide and galloping",
  "galloping",
  "fairly tight",
  "tight",
  "sharp and turning",
];
const TRAFFIC = [
  "",
  "hard-luck stories are rare",
  "traffic is seldom a problem",
  "a clear run matters",
  "getting a run is a real variable",
  "trouble in running is common",
];

/**
 * One or two sentences on how the course rides, for the race card. Numbers
 * stay in the data; the player gets the effects.
 */
export function courseCharacterWords(
  course: Course,
  distance_f: number,
  going?: GoingIndex,
): string {
  const stiff = Math.round(
    going === undefined ? course.stiffness : effectiveStiffness(course, going),
  );
  const first: string[] = [];
  first.push(
    `${capitalise(STIFFNESS[stiff] ?? "a fair test")}, ${TIGHTNESS[course.tightness] ?? "galloping"}`,
  );
  if (course.stiffness_soft !== undefined && course.stiffness_soft !== course.stiffness) {
    first.push(
      going !== undefined && going >= 5
        ? "and it rides much stiffer on this ground"
        : "and it turns into a slog when the ground goes soft",
    );
  }
  const pace =
    course.pace_bias >= 2
      ? "front-runners and prominent racers are strongly favoured"
      : course.pace_bias === 1
        ? "it pays to race handy"
        : course.pace_bias === -1
          ? "hold-up horses get their chance"
          : course.pace_bias <= -2
            ? "hold-up horses are favoured"
            : "no strong pace bias";
  const sentences = [
    `${first.join(" ")}; ${pace}; ${TRAFFIC[course.traffic_risk] ?? "a clear run matters"}.`,
  ];
  const draw = drawBiasFor(course, distance_f, going);
  if (draw && draw.strength > 0) {
    const how = draw.strength >= 3 ? "a big" : draw.strength >= 2 ? "a clear" : "a slight";
    if (draw.favoured === "pace_side") {
      sentences.push(
        `Over this trip the draw follows the pace: ${how} advantage to whichever side the leaders are on.`,
      );
    } else {
      sentences.push(
        `${capitalise(how)} advantage to ${draw.favoured} numbers over this trip${draw.condition === "soft" ? " when the ground is soft" : ""}.`,
      );
    }
  } else if (course.draw_bias.some((b) => b.condition === "soft")) {
    sentences.push("The draw only matters here when the ground is soft.");
  }
  return sentences.join(" ");
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
