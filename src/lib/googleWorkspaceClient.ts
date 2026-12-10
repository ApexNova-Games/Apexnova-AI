/**
 * Client-side REST wrappers for ALL 14 Google Workspace Integrations:
 * 1. Google Drive     2. Google Sheets    3. Gmail           4. Google Calendar
 * 5. Google Docs      6. Google Slides    7. Google Tasks    8. Google Chat
 * 9. Google Forms    10. Google Keep     11. Google Meet    12. Google Contacts (People)
 * 13. Google Picker  14. Google Classroom
 *
 * Uses strictly in-memory OAuth access tokens obtained via client-side Firebase GoogleAuthProvider.
 */

export interface WorkspaceItemSummary {
  id: string;
  title: string;
  subtitle?: string;
  snippet?: string;
  url?: string;
  meta?: string;
  raw?: unknown;
}

async function workspaceFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
      ...(init.body && !(init.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(init.headers || {}),
    },
  });

  if (res.status === 204) {
    return {} as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiErr = (data as { error?: { message?: string; status?: string } })?.error;
    const msg = apiErr?.message || `Google API request failed (${res.status}).`;
    if (res.status === 401) {
      throw new Error('Google Workspace session expired. Click Reconnect Google Workspace.');
    }
    if (res.status === 403) {
      throw new Error(
        `Permission needed or Workspace-only API (${msg}). Click "Connect This App" or ensure your Google account has access to this Workspace service.`
      );
    }
    throw new Error(msg);
  }
  return data as T;
}

// 1. GOOGLE DRIVE
export async function listDriveFiles(
  accessToken: string,
  query = '',
  pageSize = 16
): Promise<WorkspaceItemSummary[]> {
  const qParts = ['trashed = false'];
  if (query.trim()) {
    const safeQ = query.trim().replace(/'/g, "\\'");
    qParts.push(`name contains '${safeQ}'`);
  }
  const params = new URLSearchParams({
    pageSize: String(pageSize),
    q: qParts.join(' and '),
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,size)',
    orderBy: 'modifiedTime desc',
  });
  const data = await workspaceFetch<{
    files?: Array<{
      id: string;
      name: string;
      mimeType?: string;
      modifiedTime?: string;
      webViewLink?: string;
    }>;
  }>(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, accessToken);

  return (data.files || []).map((f) => ({
    id: f.id,
    title: f.name,
    subtitle: f.mimeType?.replace('application/vnd.google-apps.', 'Google ') || 'Drive File',
    meta: f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : undefined,
    url: f.webViewLink,
    raw: f,
  }));
}

export async function createDriveTextFile(
  accessToken: string,
  name: string,
  content: string
): Promise<WorkspaceItemSummary> {
  const boundary = 'apexnova_drive_boundary_2026';
  const metadata = JSON.stringify({ name: name.trim() || 'ApexNova Note.txt', mimeType: 'text/plain' });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
    `--${boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${content}\r\n--${boundary}--`;

  const created = await workspaceFetch<{ id: string; name: string; webViewLink?: string }>(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }
  );
  return {
    id: created.id,
    title: created.name,
    subtitle: 'Created in Google Drive',
    url: created.webViewLink || `https://drive.google.com/file/d/${created.id}/view`,
  };
}

export async function trashDriveFile(accessToken: string, fileId: string): Promise<void> {
  await workspaceFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({ trashed: true }),
    }
  );
}

// 2. GOOGLE SHEETS
export async function listGoogleSheets(
  accessToken: string,
  query = ''
): Promise<WorkspaceItemSummary[]> {
  const qParts = ["mimeType = 'application/vnd.google-apps.spreadsheet'", 'trashed = false'];
  if (query.trim()) {
    qParts.push(`name contains '${query.trim().replace(/'/g, "\\'")}'`);
  }
  const params = new URLSearchParams({
    pageSize: '15',
    q: qParts.join(' and '),
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
  });
  const data = await workspaceFetch<{
    files?: Array<{ id: string; name: string; modifiedTime?: string; webViewLink?: string }>;
  }>(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, accessToken);

  return (data.files || []).map((f) => ({
    id: f.id,
    title: f.name,
    subtitle: 'Google Sheet',
    meta: f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : undefined,
    url: f.webViewLink || `https://docs.google.com/spreadsheets/d/${f.id}/edit`,
  }));
}

export async function readSpreadsheetPreview(
  accessToken: string,
  spreadsheetId: string
): Promise<string> {
  const data = await workspaceFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/A1:H20`,
    accessToken
  );
  const rows = data.values || [];
  if (rows.length === 0) return '(Sheet is empty in A1:H20)';
  return rows.map((r) => r.join(' | ')).join('\n');
}

export async function createGoogleSheet(
  accessToken: string,
  title: string
): Promise<WorkspaceItemSummary> {
  const created = await workspaceFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: title.trim() || 'ApexNova Spreadsheet' },
    }),
  });
  return {
    id: created.spreadsheetId,
    title: created.properties?.title || title,
    subtitle: 'New Google Sheet created',
    url: created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
  };
}

// 3. GMAIL
export async function listGmailMessages(
  accessToken: string,
  query = '',
  maxResults = 12
): Promise<WorkspaceItemSummary[]> {
  const params = new URLSearchParams({ maxResults: String(maxResults) });
  if (query.trim()) params.set('q', query.trim());
  const list = await workspaceFetch<{ messages?: Array<{ id: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    accessToken
  );
  const ids = (list.messages || []).slice(0, 10).map((m) => m.id);
  const details = await Promise.all(
    ids.map(async (id) => {
      try {
        const msg = await workspaceFetch<{
          id: string;
          snippet?: string;
          payload?: { headers?: Array<{ name: string; value: string }> };
        }>(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
          accessToken
        );
        const headers = msg.payload?.headers || [];
        const getH = (n: string) =>
          headers.find((h) => h.name.toLowerCase() === n.toLowerCase())?.value || '';
        return {
          id: msg.id,
          title: getH('Subject') || '(No Subject)',
          subtitle: getH('From') || 'Gmail message',
          snippet: msg.snippet || '',
          meta: getH('Date').slice(0, 22),
          url: `https://mail.google.com/mail/u/0/#inbox/${msg.id}`,
        } as WorkspaceItemSummary;
      } catch {
        return null;
      }
    })
  );
  return details.filter((d): d is WorkspaceItemSummary => d !== null);
}

export async function sendGmailMessage(
  accessToken: string,
  to: string,
  subject: string,
  bodyText: string
): Promise<{ id: string }> {
  const rawMime = [
    `To: ${to.trim()}`,
    `Subject: ${subject.trim()}`,
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    bodyText,
  ].join('\r\n');
  const encoded = btoa(unescape(encodeURIComponent(rawMime)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return workspaceFetch<{ id: string }>(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ raw: encoded }),
    }
  );
}

// 4. GOOGLE CALENDAR
export async function listCalendarEvents(
  accessToken: string,
  query = ''
): Promise<WorkspaceItemSummary[]> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    maxResults: '15',
  });
  if (query.trim()) params.set('q', query.trim());
  const data = await workspaceFetch<{
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
    }>;
  }>(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`, accessToken);

  return (data.items || []).map((ev) => ({
    id: ev.id,
    title: ev.summary || '(Untitled Event)',
    subtitle: ev.start?.dateTime
      ? new Date(ev.start.dateTime).toLocaleString()
      : ev.start?.date || 'Upcoming',
    snippet: ev.description || '',
    url: ev.htmlLink,
  }));
}

export async function createCalendarEvent(
  accessToken: string,
  summary: string,
  startIso: string,
  durationMinutes = 45,
  description = ''
): Promise<WorkspaceItemSummary> {
  const startDate = new Date(startIso);
  const endDate = new Date(startDate.getTime() + Math.max(15, durationMinutes) * 60 * 1000);
  const created = await workspaceFetch<{
    id: string;
    summary?: string;
    htmlLink?: string;
  }>('https://www.googleapis.com/calendar/v3/calendars/primary/events', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      summary: summary.trim() || 'ApexNova AI Meeting',
      description,
      start: { dateTime: startDate.toISOString() },
      end: { dateTime: endDate.toISOString() },
    }),
  });
  return {
    id: created.id,
    title: created.summary || summary,
    subtitle: `Scheduled · ${startDate.toLocaleString()}`,
    url: created.htmlLink,
  };
}

// 5. GOOGLE DOCS
export async function listGoogleDocs(
  accessToken: string,
  query = ''
): Promise<WorkspaceItemSummary[]> {
  const qParts = ["mimeType = 'application/vnd.google-apps.document'", 'trashed = false'];
  if (query.trim()) qParts.push(`name contains '${query.trim().replace(/'/g, "\\'")}'`);
  const params = new URLSearchParams({
    pageSize: '15',
    q: qParts.join(' and '),
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
  });
  const data = await workspaceFetch<{
    files?: Array<{ id: string; name: string; modifiedTime?: string; webViewLink?: string }>;
  }>(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, accessToken);

  return (data.files || []).map((f) => ({
    id: f.id,
    title: f.name,
    subtitle: 'Google Doc',
    meta: f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : undefined,
    url: f.webViewLink || `https://docs.google.com/document/d/${f.id}/edit`,
  }));
}

export async function createGoogleDoc(
  accessToken: string,
  title: string,
  bodyText = ''
): Promise<WorkspaceItemSummary> {
  const doc = await workspaceFetch<{ documentId: string; title?: string }>(
    'https://docs.googleapis.com/v1/documents',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title: title.trim() || 'ApexNova Document' }),
    }
  );
  if (bodyText.trim()) {
    await workspaceFetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(doc.documentId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [{ insertText: { location: { index: 1 }, text: bodyText.trim() } }],
        }),
      }
    );
  }
  return {
    id: doc.documentId,
    title: doc.title || title,
    subtitle: 'New Google Doc created',
    url: `https://docs.google.com/document/d/${doc.documentId}/edit`,
  };
}

// 6. GOOGLE SLIDES
export async function listGoogleSlides(
  accessToken: string,
  query = ''
): Promise<WorkspaceItemSummary[]> {
  const qParts = ["mimeType = 'application/vnd.google-apps.presentation'", 'trashed = false'];
  if (query.trim()) qParts.push(`name contains '${query.trim().replace(/'/g, "\\'")}'`);
  const params = new URLSearchParams({
    pageSize: '15',
    q: qParts.join(' and '),
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
  });
  const data = await workspaceFetch<{
    files?: Array<{ id: string; name: string; modifiedTime?: string; webViewLink?: string }>;
  }>(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, accessToken);

  return (data.files || []).map((f) => ({
    id: f.id,
    title: f.name,
    subtitle: 'Google Slides Deck',
    meta: f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : undefined,
    url: f.webViewLink || `https://docs.google.com/presentation/d/${f.id}/edit`,
  }));
}

export async function createGoogleSlideDeck(
  accessToken: string,
  title: string
): Promise<WorkspaceItemSummary> {
  const deck = await workspaceFetch<{ presentationId: string; title?: string }>(
    'https://slides.googleapis.com/v1/presentations',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title: title.trim() || 'ApexNova Slide Deck' }),
    }
  );
  return {
    id: deck.presentationId,
    title: deck.title || title,
    subtitle: 'New Google Slides deck created',
    url: `https://docs.google.com/presentation/d/${deck.presentationId}/edit`,
  };
}

// 7. GOOGLE TASKS
export async function listGoogleTasks(accessToken: string): Promise<WorkspaceItemSummary[]> {
  const data = await workspaceFetch<{
    items?: Array<{ id: string; title?: string; notes?: string; status?: string; due?: string }>;
  }>('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=true&maxResults=20', accessToken);

  return (data.items || []).map((t) => ({
    id: t.id,
    title: t.title || '(Untitled Task)',
    subtitle: t.status === 'completed' ? 'Completed' : 'Open Task',
    snippet: t.notes || '',
    meta: t.due ? `Due ${new Date(t.due).toLocaleDateString()}` : undefined,
  }));
}

export async function createGoogleTask(
  accessToken: string,
  title: string,
  notes = ''
): Promise<WorkspaceItemSummary> {
  const created = await workspaceFetch<{ id: string; title?: string; notes?: string }>(
    'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title: title.trim() || 'ApexNova Task', notes }),
    }
  );
  return {
    id: created.id,
    title: created.title || title,
    subtitle: 'Added to Google Tasks',
    snippet: created.notes || '',
  };
}

// 8. GOOGLE CHAT
export async function listGoogleChatSpaces(accessToken: string): Promise<WorkspaceItemSummary[]> {
  const data = await workspaceFetch<{
    spaces?: Array<{ name: string; displayName?: string; spaceType?: string }>;
  }>('https://chat.googleapis.com/v1/spaces?pageSize=20', accessToken);

  return (data.spaces || []).map((s) => ({
    id: s.name,
    title: s.displayName || s.name,
    subtitle: s.spaceType || 'Google Chat Space',
  }));
}

export async function postGoogleChatMessage(
  accessToken: string,
  spaceName: string,
  text: string
): Promise<{ name: string }> {
  return workspaceFetch<{ name: string }>(
    `https://chat.googleapis.com/v1/${spaceName}/messages`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ text: text.trim() }),
    }
  );
}

// 9. GOOGLE FORMS
export async function listGoogleForms(
  accessToken: string,
  query = ''
): Promise<WorkspaceItemSummary[]> {
  const qParts = ["mimeType = 'application/vnd.google-apps.form'", 'trashed = false'];
  if (query.trim()) qParts.push(`name contains '${query.trim().replace(/'/g, "\\'")}'`);
  const params = new URLSearchParams({
    pageSize: '15',
    q: qParts.join(' and '),
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
  });
  const data = await workspaceFetch<{
    files?: Array<{ id: string; name: string; modifiedTime?: string; webViewLink?: string }>;
  }>(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, accessToken);

  return (data.files || []).map((f) => ({
    id: f.id,
    title: f.name,
    subtitle: 'Google Form',
    meta: f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : undefined,
    url: f.webViewLink || `https://docs.google.com/forms/d/${f.id}/edit`,
  }));
}

export async function createGoogleForm(
  accessToken: string,
  title: string
): Promise<WorkspaceItemSummary> {
  const form = await workspaceFetch<{
    formId: string;
    responderUri?: string;
    info?: { title?: string };
  }>('https://forms.googleapis.com/v1/forms', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      info: { title: title.trim() || 'ApexNova Survey Form', documentTitle: title.trim() || 'ApexNova Form' },
    }),
  });
  return {
    id: form.formId,
    title: form.info?.title || title,
    subtitle: 'New Google Form created',
    url: form.responderUri || `https://docs.google.com/forms/d/${form.formId}/edit`,
  };
}

// 10. GOOGLE KEEP
export async function listGoogleKeepNotes(accessToken: string): Promise<WorkspaceItemSummary[]> {
  const data = await workspaceFetch<{
    notes?: Array<{
      name: string;
      title?: string;
      body?: { text?: { text?: string } };
      updateTime?: string;
    }>;
  }>('https://keep.googleapis.com/v1/notes?pageSize=20', accessToken);

  return (data.notes || []).map((n) => ({
    id: n.name,
    title: n.title || '(Untitled Keep Note)',
    subtitle: 'Google Keep',
    snippet: n.body?.text?.text || '',
    meta: n.updateTime ? new Date(n.updateTime).toLocaleDateString() : undefined,
  }));
}

export async function createGoogleKeepNote(
  accessToken: string,
  title: string,
  text: string
): Promise<WorkspaceItemSummary> {
  const note = await workspaceFetch<{ name: string; title?: string }>(
    'https://keep.googleapis.com/v1/notes',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        title: title.trim() || 'ApexNova Note',
        body: { text: { text: text.trim() } },
      }),
    }
  );
  return {
    id: note.name,
    title: note.title || title,
    subtitle: 'Saved to Google Keep',
    snippet: text,
  };
}

// 11. GOOGLE MEET
export async function createGoogleMeetSpace(accessToken: string): Promise<WorkspaceItemSummary> {
  const space = await workspaceFetch<{
    name: string;
    meetingUri?: string;
    meetingCode?: string;
  }>('https://meet.googleapis.com/v2/spaces', accessToken, {
    method: 'POST',
    body: JSON.stringify({}),
  });
  return {
    id: space.name,
    title: space.meetingCode ? `Meet · ${space.meetingCode}` : 'Instant Google Meet Space',
    subtitle: space.meetingUri || 'Google Meet Room',
    url: space.meetingUri,
  };
}

// 12. GOOGLE CONTACTS (PEOPLE API)
export async function listGoogleContacts(
  accessToken: string,
  query = ''
): Promise<WorkspaceItemSummary[]> {
  const endpoint = query.trim()
    ? `https://people.googleapis.com/v1/people:searchContacts?query=${encodeURIComponent(query.trim())}&readMask=names,emailAddresses,phoneNumbers&pageSize=15`
    : 'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers&pageSize=20';

  const data = await workspaceFetch<{
    connections?: Array<{
      resourceName: string;
      names?: Array<{ displayName?: string }>;
      emailAddresses?: Array<{ value?: string }>;
      phoneNumbers?: Array<{ value?: string }>;
    }>;
    results?: Array<{
      person?: {
        resourceName: string;
        names?: Array<{ displayName?: string }>;
        emailAddresses?: Array<{ value?: string }>;
        phoneNumbers?: Array<{ value?: string }>;
      };
    }>;
  }>(endpoint, accessToken);

  const people = data.connections || (data.results || []).map((r) => r.person).filter(Boolean);
  return people.map((p) => {
    const person = p!;
    return {
      id: person.resourceName,
      title: person.names?.[0]?.displayName || person.emailAddresses?.[0]?.value || 'Contact',
      subtitle: person.emailAddresses?.[0]?.value || person.phoneNumbers?.[0]?.value || 'Google Contact',
      meta: person.phoneNumbers?.[0]?.value,
    };
  });
}

export async function createGoogleContact(
  accessToken: string,
  givenName: string,
  email: string
): Promise<WorkspaceItemSummary> {
  const created = await workspaceFetch<{ resourceName: string }>(
    'https://people.googleapis.com/v1/people:createContact',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        names: [{ givenName: givenName.trim() }],
        emailAddresses: email.trim() ? [{ value: email.trim() }] : undefined,
      }),
    }
  );
  return {
    id: created.resourceName,
    title: givenName.trim(),
    subtitle: email.trim() || 'Added to Google Contacts',
  };
}

// 13. GOOGLE PICKER (Interactive Drive File Picker using OAuth Token)
export async function listPickerDriveFiles(
  accessToken: string,
  query = ''
): Promise<WorkspaceItemSummary[]> {
  return listDriveFiles(accessToken, query, 24);
}

// 14. GOOGLE CLASSROOM
export async function listClassroomCourses(accessToken: string): Promise<WorkspaceItemSummary[]> {
  const data = await workspaceFetch<{
    courses?: Array<{
      id: string;
      name?: string;
      section?: string;
      courseState?: string;
      alternateLink?: string;
    }>;
  }>('https://classroom.googleapis.com/v1/courses?pageSize=20', accessToken);

  return (data.courses || []).map((c) => ({
    id: c.id,
    title: c.name || 'Classroom Course',
    subtitle: c.section || c.courseState || 'Google Classroom',
    url: c.alternateLink,
  }));
}

export async function createClassroomAnnouncement(
  accessToken: string,
  courseId: string,
  text: string
): Promise<{ id: string }> {
  return workspaceFetch<{ id: string }>(
    `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/announcements`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ text: text.trim(), state: 'PUBLISHED' }),
    }
  );
}
