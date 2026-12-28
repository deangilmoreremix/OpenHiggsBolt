export const authoringView = 'aid/authoring/index';

type AuthoringKind = 'skill' | 'agent';
export type AuthoringAccess = Record<AuthoringKind, boolean>;

export interface WorkspaceTab {
  view: string;
  title: string;
  authoring?: AuthoringKind;
  fallbackOnly?: true;
}

export interface AdminWorkspace {
  title: string;
  tabs: WorkspaceTab[];
}

export const adminWorkspaces: AdminWorkspace[] = [
  { title: 'Skill Management', tabs: [
    { view: 'aid/skill/index', title: 'Skill list' },
    { view: authoringView, title: 'Skill authoring', authoring: 'skill' }
  ] },
  { title: 'Agent Management', tabs: [
    { view: 'aid/runtimeAgent/index', title: 'Legacy Agent', fallbackOnly: true },
    { view: authoringView, title: 'Assistant Agent', authoring: 'agent' }
  ] },
  { title: 'Voice Management', tabs: [
    { view: 'aid/voicelibrary/index', title: 'Voice library' },
    { view: 'aid/voicetag/index', title: 'Tag management' }
  ] },
  { title: 'Error Rule Management', tabs: [
    { view: 'aid/errorrule/index', title: 'Detection rules' },
    { view: 'aid/errorlog/index', title: 'Unrecognized samples' }
  ] },
  { title: 'Invitations & Rebates', tabs: [
    { view: 'aid/inviterelation/index', title: 'Invitation relations' },
    { view: 'aid/inviterebate/index', title: 'Rebate ledger' }
  ] }
];

export function getAuthoringAccess(hasPermission: (permission: string) => boolean): AuthoringAccess {
  return {
    skill: hasPermission('aid:skill:list') || hasPermission('aid:skill:query') || hasPermission('aid:skill:edit'),
    agent: hasPermission('aid:assistant:agent:list') || hasPermission('aid:assistant:agent:query') ||
      hasPermission('aid:assistant:agent:edit')
  };
}

export function authoringKind(search: string): AuthoringKind | undefined {
  const kind = new URLSearchParams(search).get('kind');
  return kind === 'skill' || kind === 'agent' ? kind : undefined;
}

export function authoringTitle(kind?: AuthoringKind) {
  return kind === 'agent' ? 'Assistant Agent' : kind === 'skill' ? 'Skill authoring' : 'Agent / Skill authoring';
}

export function scopedAuthoringTab(view: string | undefined, path: string, search: string) {
  const kind = view === authoringView ? authoringKind(search) : undefined;
  return kind ? { key: path + '?kind=' + kind, title: authoringTitle(kind) } : undefined;
}

export function entityId(value: string | null): string | undefined {
  return value && /^[1-9]\d{0,19}$/.test(value) ? value : undefined;
}

export function workspaceTabPath(path: string, tab: WorkspaceTab) {
  return tab.authoring ? path + '?kind=' + tab.authoring : path;
}
