/// <reference path="../pb_data/types.d.ts" />
migrate((db) => {
  const dao = new Dao(db);

  // 1. Add encrypted WebCal calendarFeedToken to users and lock client direct writes
  try {
    const users = dao.findCollectionByNameOrId("_pb_users_auth_");
    if (users) {
      if (!users.schema.getFieldByName("calendarFeedToken")) {
        users.schema.addField(new SchemaField({
          id: "users_calendarFeedToken",
          name: "calendarFeedToken",
          type: "text",
          required: false,
          options: { min: 0, max: 255, pattern: "" }
        }));
      }
      users.updateRule =
        '@request.auth.id != "" && id = @request.auth.id && ' +
        '(@request.data.role:isset = false || @request.data.role = role) && ' +
        '(@request.data.lastBriefingAt:isset = false || @request.data.lastBriefingAt = lastBriefingAt) && ' +
        '(@request.data.telegramDeliveryStatus:isset = false || @request.data.telegramDeliveryStatus = telegramDeliveryStatus) && ' +
        '(@request.data.calendarFeedToken:isset = false || @request.data.calendarFeedToken = calendarFeedToken)';
      dao.saveCollection(users);
    }
  } catch (_) {}

  // 2. Add document file attachment fields (PDF / DOCX / TXT / MD) to cv_artifacts
  try {
    const cvs = dao.findCollectionByNameOrId("cv_artifacts");
    if (cvs) {
      if (!cvs.schema.getFieldByName("file")) {
        cvs.schema.addField(new SchemaField({
          id: "cv_file",
          name: "file",
          type: "file",
          required: false,
          options: {
            maxSelect: 1,
            maxSize: 10485760,
            mimeTypes: [
              "application/pdf",
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              "text/plain",
              "text/markdown"
            ],
            thumbs: []
          }
        }));
      }
      if (!cvs.schema.getFieldByName("fileName")) {
        cvs.schema.addField(new SchemaField({
          id: "cv_fileName",
          name: "fileName",
          type: "text",
          required: false,
          options: { min: 0, max: 160, pattern: "" }
        }));
      }
      dao.saveCollection(cvs);
    }
  } catch (_) {}
}, (db) => {
  const dao = new Dao(db);
  try {
    const users = dao.findCollectionByNameOrId("_pb_users_auth_");
    if (users) {
      users.updateRule =
        '@request.auth.id != "" && id = @request.auth.id && ' +
        '(@request.data.role:isset = false || @request.data.role = role) && ' +
        '(@request.data.lastBriefingAt:isset = false || @request.data.lastBriefingAt = lastBriefingAt) && ' +
        '(@request.data.telegramDeliveryStatus:isset = false || @request.data.telegramDeliveryStatus = telegramDeliveryStatus)';
      dao.saveCollection(users);
    }
  } catch (_) {}
});
