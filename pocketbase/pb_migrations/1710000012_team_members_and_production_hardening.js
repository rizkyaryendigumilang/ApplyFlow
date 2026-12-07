/// <reference path="../pb_data/types.d.ts" />
migrate((db) => {
  const dao = new Dao(db);

  // Add multi-tenant team_members collection for persisted workspace invites & roles
  const existing = (() => {
    try {
      return dao.findCollectionByNameOrId("team_members");
    } catch (_) {
      return null;
    }
  })();

  if (!existing) {
    const teamMembers = new Collection({
      id: "team_members",
      name: "team_members",
      type: "base",
      schema: [
        {
          id: "owner",
          name: "owner",
          type: "relation",
          required: true,
          options: { collectionId: "_pb_users_auth_", cascadeDelete: true, maxSelect: 1 },
        },
        {
          id: "name",
          name: "name",
          type: "text",
          required: true,
          options: { min: 1, max: 120, pattern: "\\S" },
        },
        {
          id: "email",
          name: "email",
          type: "email",
          required: true,
          options: { exceptDomains: [], onlyDomains: [] },
        },
        {
          id: "role",
          name: "role",
          type: "select",
          required: true,
          options: { maxSelect: 1, values: ["Admin", "Candidate", "Career Coach", "Recruiter"] },
        },
        {
          id: "status",
          name: "status",
          type: "select",
          required: true,
          options: { maxSelect: 1, values: ["Active", "Invited", "Suspended"] },
        },
        {
          id: "joinedAt",
          name: "joinedAt",
          type: "date",
          required: false,
          options: { min: "", max: "" },
        },
        {
          id: "lastInviteSentAt",
          name: "lastInviteSentAt",
          type: "date",
          required: false,
          options: { min: "", max: "" },
        },
        {
          id: "notes",
          name: "notes",
          type: "text",
          required: false,
          options: { min: 0, max: 500, pattern: "" },
        },
      ],
      indexes: [
        "CREATE INDEX idx_team_owner_status ON team_members (owner, status)",
        "CREATE UNIQUE INDEX idx_team_owner_email ON team_members (owner, email)",
      ],
      listRule: '@request.auth.id != "" && owner = @request.auth.id',
      viewRule: '@request.auth.id != "" && owner = @request.auth.id',
      createRule: '@request.auth.id != "" && owner = @request.auth.id',
      updateRule: '@request.auth.id != "" && owner = @request.auth.id',
      deleteRule: '@request.auth.id != "" && owner = @request.auth.id',
    });
    dao.saveCollection(teamMembers);
  }
}, (db) => {
  const dao = new Dao(db);
  try {
    const col = dao.findCollectionByNameOrId("team_members");
    if (col) dao.deleteCollection(col);
  } catch (_) {}
});
