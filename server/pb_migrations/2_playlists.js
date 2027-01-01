/// <reference path="../pb_data/types.d.ts" />
// A playlist is a name and an ordered list of links to songs. Deleting a song takes it out of every playlist.
migrate((app) => {
  const signedIn = '@request.auth.id != "" && @request.auth.collectionName = "users"';
  const admin = '@request.auth.role = "admin" && @request.auth.collectionName = "users"';
  app.save(new Collection({
    type: "base", name: "playlists",
    listRule: signedIn, viewRule: signedIn, createRule: admin, updateRule: admin, deleteRule: admin,
    fields: [
      { name: "name", type: "text", required: true, max: 200 },
      { name: "songs", type: "relation", collectionId: app.findCollectionByNameOrId("songs").id, maxSelect: 500, cascadeDelete: false },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
  }));
}, (app) => {
  app.delete(app.findCollectionByNameOrId("playlists"));
});
