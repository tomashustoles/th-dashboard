/**
 * Google Tasks feed for the dashboard.
 *
 * Google Reminders (Assistant, Calendar) moved into Google Tasks in 2023, so this
 * script reads every open task from all your task lists and returns them as JSON.
 * It runs under your own Google account, so the dashboard never holds your
 * Google login. Only someone with the secret KEY below can read the list.
 *
 * Setup (5 minutes):
 *  1. Go to https://script.google.com and create a new project. Paste this file in.
 *  2. Change KEY to a long random string.
 *  3. In the left sidebar: Services (+) > Google Tasks API > Add.
 *  4. Deploy > New deployment > type "Web app".
 *     Execute as: Me.  Who has access: Anyone.  Deploy, allow access.
 *  5. Copy the Web app URL (ends in /exec).
 *  6. In Netlify: Site configuration > Environment variables:
 *       TASKS_URL = the /exec URL
 *       TASKS_KEY = the same KEY as below
 *     Then redeploy the site.
 */

var KEY = 'change-me-to-a-long-random-string';

function doGet(e) {
  if (!e || !e.parameter || e.parameter.key !== KEY) {
    return json_({ error: 'unauthorized' });
  }
  var out = [];
  var lists = (Tasks.Tasklists.list({ maxResults: 20 }).items) || [];
  for (var i = 0; i < lists.length; i++) {
    var res = Tasks.Tasks.list(lists[i].id, { showCompleted: false, showHidden: false, maxResults: 100 });
    var items = res.items || [];
    for (var j = 0; j < items.length; j++) {
      var t = items[j];
      if (!t.title || t.status === 'completed' || t.parent) continue;  // skip subtasks
      out.push({ title: t.title, due: t.due || null, list: lists[i].title, updated: t.updated });
    }
  }
  // Dated tasks first, earliest due on top; then undated, newest first.
  out.sort(function (a, b) {
    if (a.due && b.due) return a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
    if (a.due) return -1;
    if (b.due) return 1;
    return a.updated > b.updated ? -1 : 1;
  });
  return json_({ tasks: out.slice(0, 30) });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
