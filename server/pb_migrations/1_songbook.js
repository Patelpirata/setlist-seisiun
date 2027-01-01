/// <reference path="../pb_data/types.d.ts" />
// Tables and who may touch them. "admin" may change songs; any signed-in person may read them.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new TextField({ name: "username", required: true, max: 40, pattern: "^[a-z0-9_-]+$" }));
  users.fields.add(new SelectField({ name: "role", values: ["admin", "viewer"], maxSelect: 1, required: true }));
  users.fields.getByName("email").required = false;
  users.indexes = [...users.indexes, "CREATE UNIQUE INDEX idx_users_username ON users (username)"];
  users.passwordAuth.identityFields = ["username"];
  users.authAlert.enabled = false;
  // Nobody signs up or edits a login from the page
  users.listRule = null; users.viewRule = "id = @request.auth.id";
  users.createRule = null; users.updateRule = null; users.deleteRule = null;
  app.save(users);

  const signedIn = '@request.auth.id != "" && @request.auth.collectionName = "users"';
  const admin = '@request.auth.role = "admin" && @request.auth.collectionName = "users"';
  app.save(new Collection({
    type: "base", name: "songs",
    listRule: signedIn, viewRule: signedIn, createRule: admin, updateRule: admin, deleteRule: admin,
    fields: [
      { name: "title", type: "text", required: true, max: 200 },
      { name: "artist", type: "text", max: 200 },
      { name: "key", type: "text", max: 10 },
      { name: "capo", type: "number", min: 0, max: 12, onlyInt: true },
      { name: "tempo", type: "number", min: 0, max: 400, onlyInt: true },
      { name: "body", type: "text", max: 100000 },
      { name: "notes", type: "text", max: 5000 },
      { name: "checked", type: "bool" },
      { name: "page", type: "number", min: 0, onlyInt: true },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_songs_title ON songs (title)"],
  }));
}, (app) => {
  app.delete(app.findCollectionByNameOrId("songs"));
});
