# Lok Bots

Open [the character sheet](index.html) locally and switch the state to see all three respond. Each pose is a standalone, static SVG with a transparent background. The collection, including its artwork, uses the [MIT license](LICENSE).

| Character | Design reference | Bot role |
| --- | --- | --- |
| Patang | The curved bamboo cross-spar, translucent-looking panels and tied paper tail of a rooftop kite | A scout. Its wide sail gives the upward thinking glance room to read. |
| Lehar | Fish motifs, double contours and hatched infill associated with Mithila (Madhubani) painting | A guide. Ornament clusters near the tail to leave the face clear. This is an original motif study. |
| Interval | A twin-reel projector from a single-screen cinema booth | A storyteller. The reels form ears and the brass lens gives it a profile even at rest. |

## Use

Copy the svg directory into your static assets. Each bot uses the same six filenames, so switching state only changes the image URL.

```html
<img id="guide" src="svg/lehar/idle.svg" width="64" height="64" alt="Guide is ready">
<script>
  const guide = document.querySelector('#guide');
  guide.src = 'svg/lehar/thinking.svg';
  guide.alt = 'Guide is thinking';
</script>
```

Use an empty alt attribute when nearby text already announces status. Idle looks forward, thinking looks up with one brow raised, working looks down, waiting has flat lids, blocked has crossed eyes and done has smiling arches.

## Design and provenance

[Open Bot Avatar](https://github.com/DominikScholz/open-bot-avatar) defines an outline and eye placement in a 100-unit square and distinguishes activity from material. We borrow its six activity names and coordinate space. Here, separate body and eye groups allow layered paper, paint and enamel details. Assets are drawn in build.py and exported with `python3 build.py`. The files use their own layered format. Integration with the upstream JSON importer would require a silhouette-only definition.

For further visual research see [Madhubani district's introduction to Mithila painting](https://madhubani.nic.in/art-culture/). For a next study, try a contemporary tarpa-playing bot with an instrument-led silhouette, developed with a Warli practitioner. For a comic direction, an original neighbourhood puzzle-solver could unfold a map while thinking. Give it its own silhouette, props and personality.

“Inspired by” alone gives no permission to reuse a particular drawing or recognizable character design. Keep sketches and source notes, draw motifs independently, and obtain permission for adaptations of specific comics, film likenesses or contemporary artworks. Traditional subject matter can appear in a modern artist's protected work. The project license covers the files here. See the [Indian Copyright Office handbook](https://copyright.gov.in/Documents/handbook.html).
