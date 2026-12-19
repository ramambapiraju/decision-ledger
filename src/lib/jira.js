// Jira reads run as the current user, so people only see issues they already have access to.
import api, { route } from '@forge/api';

export async function getIssue(issueKey) {
  const res = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,labels,components,status`);
  if (res.status === 404) {
    throw Object.assign(new Error(`Issue ${issueKey} was not found, or you don't have access to it.`), {
      userFacing: true,
    });
  }
  if (!res.ok) throw new Error(`Jira returned ${res.status} for ${issueKey}`);
  return res.json();
}

export async function getMyself() {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/myself`);
    if (!res.ok) return null;
    const me = await res.json();
    return { accountId: me.accountId, displayName: me.displayName };
  } catch {
    return null;
  }
}
