/// <reference path="../pb_data/types.d.ts" />
migrate((db) => {
  const dao = new Dao(db);

  // 1. Harden users rules, prevent role/cron self-mutation, ensure null manageRule, & disallow SVG avatars
  try {
    const users = dao.findCollectionByNameOrId("_pb_users_auth_");
    if (users) {
      users.listRule = '@request.auth.id != "" && id = @request.auth.id';
      users.viewRule = '@request.auth.id != "" && id = @request.auth.id';
      users.createRule = '@request.data.role:isset = false || @request.data.role = "candidate"';
      users.updateRule = '@request.auth.id != "" && id = @request.auth.id && @request.data.role:changed = false && @request.data.lastBriefingAt:changed = false && @request.data.telegramDeliveryStatus:changed = false';
      users.deleteRule = '@request.auth.id != "" && id = @request.auth.id';
      if (users.options && typeof users.options === "object") {
        users.options.manageRule = null;
      }
      const avatarField = users.schema.getFieldByName("avatar");
      if (avatarField && avatarField.options) {
        avatarField.options.mimeTypes = ["image/jpeg", "image/png", "image/webp"];
      }
      dao.saveCollection(users);
    }
  } catch (_) {}

  // 2. Harden updateRule across all 13 multi-tenant collections to prevent owner reassignment & cross-tenant relation swapping
  const updateRuleOverrides = {
    applications: '@request.auth.id != "" && owner = @request.auth.id && (cvArtifact = "" || cvArtifact.owner = @request.auth.id) && (leadSource = "" || leadSource.owner = @request.auth.id) && @request.data.owner:changed = false && (@request.data.cvArtifact:isset = false || @request.data.cvArtifact = "" || @request.data.cvArtifact.owner = @request.auth.id) && (@request.data.leadSource:isset = false || @request.data.leadSource = "" || @request.data.leadSource.owner = @request.auth.id)',
    interviews: '@request.auth.id != "" && owner = @request.auth.id && application.owner = @request.auth.id && @request.data.owner:changed = false && (@request.data.application:isset = false || @request.data.application.owner = @request.auth.id)',
    cv_artifacts: '@request.auth.id != "" && owner = @request.auth.id && @request.data.owner:changed = false',
    applyflow_drafts: '@request.auth.id != "" && owner = @request.auth.id && (selectedCvArtifact = "" || selectedCvArtifact.owner = @request.auth.id) && @request.data.owner:changed = false && (@request.data.selectedCvArtifact:isset = false || @request.data.selectedCvArtifact = "" || @request.data.selectedCvArtifact.owner = @request.auth.id)',
    candidate_profiles: '@request.auth.id != "" && owner = @request.auth.id && @request.data.owner:changed = false',
    job_leads: '@request.auth.id != "" && owner = @request.auth.id && (promotedApplication = "" || promotedApplication.owner = @request.auth.id) && @request.data.owner:changed = false && (@request.data.promotedApplication:isset = false || @request.data.promotedApplication = "" || @request.data.promotedApplication.owner = @request.auth.id)',
    gmail_connections: '@request.auth.id != "" && owner = @request.auth.id && @request.data.owner:changed = false',
    application_events: '@request.auth.id != "" && owner = @request.auth.id && application.owner = @request.auth.id && @request.data.owner:changed = false && (@request.data.application:isset = false || @request.data.application.owner = @request.auth.id)',
    recruitment_notifications: '@request.auth.id != "" && owner = @request.auth.id && (matchedApplication = "" || matchedApplication.owner = @request.auth.id) && @request.data.owner:changed = false && (@request.data.matchedApplication:isset = false || @request.data.matchedApplication = "" || @request.data.matchedApplication.owner = @request.auth.id)',
    offers: '@request.auth.id != "" && owner = @request.auth.id && (application = "" || application.owner = @request.auth.id) && @request.data.owner:changed = false && (@request.data.application:isset = false || @request.data.application = "" || @request.data.application.owner = @request.auth.id)',
    professional_contacts: '@request.auth.id != "" && owner = @request.auth.id && (associatedApplication = "" || associatedApplication.owner = @request.auth.id) && @request.data.owner:changed = false && (@request.data.associatedApplication:isset = false || @request.data.associatedApplication = "" || @request.data.associatedApplication.owner = @request.auth.id)',
    scraped_jobs: '@request.auth.id != "" && owner = @request.auth.id && @request.data.owner:changed = false',
    team_members: '@request.auth.id != "" && owner = @request.auth.id && @request.data.owner:changed = false',
  };

  Object.keys(updateRuleOverrides).forEach((name) => {
    try {
      const col = dao.findCollectionByNameOrId(name);
      if (col) {
        col.updateRule = updateRuleOverrides[name];
        dao.saveCollection(col);
      }
    } catch (_) {}
  });
}, (db) => {
  const dao = new Dao(db);
  try {
    const users = dao.findCollectionByNameOrId("_pb_users_auth_");
    if (users) {
      users.listRule = "id = @request.auth.id";
      users.viewRule = "id = @request.auth.id";
      users.createRule = "";
      users.updateRule = "id = @request.auth.id";
      users.deleteRule = "id = @request.auth.id";
      dao.saveCollection(users);
    }
  } catch (_) {}
});
