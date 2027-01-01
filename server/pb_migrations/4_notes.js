/// <reference path="../pb_data/types.d.ts" />
// Notes for the band on a song, written by the admin. ("notes" on a song is something else: what the import was unsure of.)
migrate((app) => {
  const songs = app.findCollectionByNameOrId("songs");
  songs.fields.add(new TextField({ name: "memo", max: 5000 }));
  app.save(songs);
}, (app) => {
  const songs = app.findCollectionByNameOrId("songs");
  songs.fields.removeByName("memo");
  app.save(songs);
});
