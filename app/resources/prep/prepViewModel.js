// app/resources/prep/prepViewModel.js

export function buildPrepAudioTracks(resource) {
  const audioTracks = [];

  if (Array.isArray(resource?.audioTracks)) {
    resource.audioTracks.forEach((track, index) => {
      if (!track) return;

      const url =
        track.fileUrl ||
        track.url ||
        (track.file && track.file.asset && track.file.asset.url);

      if (!url) return;

      audioTracks.push({
        id: track._key || `track_${index}`,
        label: track.label || `Track ${index + 1}`,
        url,
      });
    });
  }

  if (resource?.audioUrl) {
    audioTracks.unshift({
      id: "main-audio",
      label: "Main audio",
      url: resource.audioUrl,
    });
  }

  return audioTracks;
}
