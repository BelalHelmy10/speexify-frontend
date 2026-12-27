// Never mutate a cached library shared by staff and learners.
export const visibleInClass = (resource) =>
  resource._id !== "resource-speexify-journey-a0-01-coach-guide";

export function withoutJourneyGuide(tracks) {
  return tracks.map((track) => track._id !== "track-speexify-journey" ? track : {
    ...track,
    levels: track.levels.map((level) => ({
      ...level,
      subLevels: level.subLevels.map((sub) => ({
        ...sub,
        units: sub.units.map((unit) => ({
          ...unit, resources: unit.resources.filter(visibleInClass),
        })),
      })),
    })),
  });
}
