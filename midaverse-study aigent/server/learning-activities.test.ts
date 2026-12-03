import { describe, expect, it } from "vitest";
import { activities, activitiesForGrade, verifiedActivityForAnswer } from "../shared/learning-activities";

describe("grade-scoped leaderboard activity verification", () => {
  it("keeps activity identifiers unique", () => {
    const ids = activities.map((activity) => activity.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("accepts a correct grade-nine answer and returns the catalog grade", () => {
    const [activity] = activitiesForGrade(9);
    expect(verifiedActivityForAnswer(activity.id, activity.correctIndex)).toMatchObject({ id: activity.id, grade: 9 });
  });

  it("accepts a correct generic answer for the selected grade", () => {
    const [activity] = activitiesForGrade(10);
    expect(verifiedActivityForAnswer(activity.id, activity.correctIndex)).toMatchObject({ id: activity.id, grade: 10 });
  });

  it("rejects wrong answers and unknown activity ids", () => {
    const activity = activitiesForGrade(8)[0];
    const wrongAnswer = (activity.correctIndex + 1) % activity.options.length;
    expect(verifiedActivityForAnswer(activity.id, wrongAnswer)).toBeNull();
    expect(verifiedActivityForAnswer("client-supplied-points", activity.correctIndex)).toBeNull();
  });
});
