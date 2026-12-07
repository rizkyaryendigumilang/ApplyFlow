/// <reference path="../pb_data/types.d.ts" />
migrate((db) => {
  const dao = new Dao(db);

  // 1. users: persist CRM preferences & custom platforms; ensure default name/avatar metadata matches pb_schema.json
  const users = dao.findCollectionByNameOrId("_pb_users_auth_");
  if (!users.schema.getFieldByName("name")) {
    users.schema.addField(new SchemaField({
      name: "name",
      type: "text",
      required: false,
      options: { min: 0, max: 120, pattern: "" }
    }));
  }
  if (!users.schema.getFieldByName("avatar")) {
    users.schema.addField(new SchemaField({
      name: "avatar",
      type: "file",
      required: false,
      options: { maxSelect: 1, maxSize: 5242880, mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/svg+xml"], thumbs: [] }
    }));
  }
  users.schema.addField(new SchemaField({
    name: "crmPreferences",
    type: "json",
    required: false,
    options: { maxSize: 50000 }
  }));
  users.schema.addField(new SchemaField({
    name: "customPlatforms",
    type: "json",
    required: false,
    options: { maxSize: 50000 }
  }));
  dao.saveCollection(users);

  // 2. applications: enforce leadSource ownership & index externalJobId
  const applications = dao.findCollectionByNameOrId("applications");
  const appRule = '@request.auth.id != "" && owner = @request.auth.id && (cvArtifact = "" || cvArtifact.owner = @request.auth.id) && (leadSource = "" || leadSource.owner = @request.auth.id)';
  applications.listRule = appRule;
  applications.viewRule = appRule;
  applications.createRule = appRule;
  applications.updateRule = appRule;
  applications.deleteRule = appRule;
  const appExtIdx = "CREATE INDEX idx_app_owner_ext ON applications (owner, externalJobId)";
  if (!applications.indexes.includes(appExtIdx)) {
    applications.indexes.push(appExtIdx);
  }
  dao.saveCollection(applications);

  // 3. interviews: validate meetingLink as url
  const interviews = dao.findCollectionByNameOrId("interviews");
  const meetingLinkField = interviews.schema.getFieldByName("meetingLink");
  if (meetingLinkField) {
    meetingLinkField.type = "url";
    meetingLinkField.options = { exceptDomains: [], onlyDomains: [] };
  }
  dao.saveCollection(interviews);

  // 4. candidate_profiles: validate profile URLs as url
  const profiles = dao.findCollectionByNameOrId("candidate_profiles");
  ["linkedinUrl", "githubUrl", "portfolioUrl"].forEach((fieldName) => {
    const field = profiles.schema.getFieldByName(fieldName);
    if (field) {
      field.type = "url";
      field.options = { exceptDomains: [], onlyDomains: [] };
    }
  });
  dao.saveCollection(profiles);

  // 5. job_leads: enforce promotedApplication ownership
  const leads = dao.findCollectionByNameOrId("job_leads");
  const leadsRule = '@request.auth.id != "" && owner = @request.auth.id && (promotedApplication = "" || promotedApplication.owner = @request.auth.id)';
  leads.listRule = leadsRule;
  leads.viewRule = leadsRule;
  leads.createRule = leadsRule;
  leads.updateRule = leadsRule;
  leads.deleteRule = leadsRule;
  dao.saveCollection(leads);

  // 6. application_events: register partial unique index inside collection metadata
  db.newQuery("DROP INDEX IF EXISTS idx_events_owner_msg").execute();
  const events = dao.findCollectionByNameOrId("application_events");
  const eventsMsgIdx = "CREATE UNIQUE INDEX idx_events_owner_msg ON application_events (owner, gmailMessageId) WHERE gmailMessageId != '' AND gmailMessageId IS NOT NULL";
  if (!events.indexes.includes(eventsMsgIdx)) {
    events.indexes.push(eventsMsgIdx);
  }
  dao.saveCollection(events);

  // 7. recruitment_notifications: add read state fields, matchedApplication ownership, & index metadata
  db.newQuery("DROP INDEX IF EXISTS idx_notif_owner_msg").execute();
  const notifs = dao.findCollectionByNameOrId("recruitment_notifications");
  notifs.schema.addField(new SchemaField({
    name: "isRead",
    type: "bool",
    required: false,
    options: {}
  }));
  notifs.schema.addField(new SchemaField({
    name: "readAt",
    type: "date",
    required: false,
    options: { min: "", max: "" }
  }));
  const notifsRule = '@request.auth.id != "" && owner = @request.auth.id && (matchedApplication = "" || matchedApplication.owner = @request.auth.id)';
  notifs.listRule = notifsRule;
  notifs.viewRule = notifsRule;
  notifs.createRule = notifsRule;
  notifs.updateRule = notifsRule;
  notifs.deleteRule = notifsRule;
  const notifsMsgIdx = "CREATE UNIQUE INDEX idx_notif_owner_msg ON recruitment_notifications (owner, gmailMessageId) WHERE gmailMessageId != '' AND gmailMessageId IS NOT NULL";
  if (!notifs.indexes.includes(notifsMsgIdx)) {
    notifs.indexes.push(notifsMsgIdx);
  }
  dao.saveCollection(notifs);

  // 8. offers: make application optional, align enum values with frontend OfferRecord, & guard optional application owner
  const offers = dao.findCollectionByNameOrId("offers");
  const offerAppField = offers.schema.getFieldByName("application");
  if (offerAppField) {
    offerAppField.required = false;
  }
  const placementField = offers.schema.getFieldByName("placementType");
  if (placementField) {
    placementField.options = { maxSelect: 1, values: ["Full-time", "Part-time", "Contract", "In-house", "Vendor / Outsource"] };
  }
  const workModeField = offers.schema.getFieldByName("workMode");
  if (workModeField) {
    workModeField.options = { maxSelect: 1, values: ["Remote", "In-person", "Hybrid", "On-site"] };
  }
  const offersRule = '@request.auth.id != "" && owner = @request.auth.id && (application = "" || application.owner = @request.auth.id)';
  offers.listRule = offersRule;
  offers.viewRule = offersRule;
  offers.createRule = offersRule;
  offers.updateRule = offersRule;
  offers.deleteRule = offersRule;
  dao.saveCollection(offers);

  // 9. professional_contacts: enforce associatedApplication ownership
  const contacts = dao.findCollectionByNameOrId("professional_contacts");
  const contactsRule = '@request.auth.id != "" && owner = @request.auth.id && (associatedApplication = "" || associatedApplication.owner = @request.auth.id)';
  contacts.listRule = contactsRule;
  contacts.viewRule = contactsRule;
  contacts.createRule = contactsRule;
  contacts.updateRule = contactsRule;
  contacts.deleteRule = contactsRule;
  dao.saveCollection(contacts);

  // 10. scraped_jobs: persist Loker Scraper links per user
  const scrapedJobs = new Collection({
    id: "scraped_jobs",
    name: "scraped_jobs",
    type: "base",
    schema: [
      { id: "owner", name: "owner", type: "relation", required: true, options: { collectionId: "_pb_users_auth_", cascadeDelete: true, maxSelect: 1 } },
      { id: "url", name: "url", type: "url", required: true, options: { exceptDomains: [], onlyDomains: [] } },
      { id: "title", name: "title", type: "text", required: true, options: { min: 1, max: 200, pattern: "\\S" } },
      { id: "company", name: "company", type: "text", required: false, options: { min: 0, max: 120, pattern: "" } },
      { id: "platform", name: "platform", type: "text", required: false, options: { min: 0, max: 60, pattern: "" } },
      { id: "domain", name: "domain", type: "text", required: false, options: { min: 0, max: 120, pattern: "" } },
      { id: "notes", name: "notes", type: "text", required: false, options: { min: 0, max: 2000, pattern: "" } },
      { id: "isSavedToPipeline", name: "isSavedToPipeline", type: "bool", required: false, options: {} },
    ],
    indexes: [
      "CREATE INDEX idx_scraped_owner_created ON scraped_jobs (owner, created)",
      "CREATE UNIQUE INDEX idx_scraped_owner_url ON scraped_jobs (owner, url)"
    ],
    listRule: '@request.auth.id != "" && owner = @request.auth.id',
    viewRule: '@request.auth.id != "" && owner = @request.auth.id',
    createRule: '@request.auth.id != "" && owner = @request.auth.id',
    updateRule: '@request.auth.id != "" && owner = @request.auth.id',
    deleteRule: '@request.auth.id != "" && owner = @request.auth.id',
  });
  dao.saveCollection(scrapedJobs);
}, (db) => {
  const dao = new Dao(db);
  try {
    const scraped = dao.findCollectionByNameOrId("scraped_jobs");
    if (scraped) dao.deleteCollection(scraped);
  } catch (_) {}
  try {
    const users = dao.findCollectionByNameOrId("_pb_users_auth_");
    users.schema.removeField("crmPreferences");
    users.schema.removeField("customPlatforms");
    dao.saveCollection(users);
  } catch (_) {}
  try {
    const notifs = dao.findCollectionByNameOrId("recruitment_notifications");
    notifs.schema.removeField("isRead");
    notifs.schema.removeField("readAt");
    dao.saveCollection(notifs);
  } catch (_) {}
});
