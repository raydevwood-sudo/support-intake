const TOKEN_STORAGE_KEY = "support_intake_gh_token";
const USER_STORAGE_KEY = "support_intake_gh_user";
const STATE_STORAGE_KEY = "support_intake_oauth_state";

let settings = null;
let ghToken = sessionStorage.getItem(TOKEN_STORAGE_KEY) || null;
let ghUser = JSON.parse(sessionStorage.getItem(USER_STORAGE_KEY) || "null");

const els = {
  brandName: document.getElementById("brand-name"),
  loginBtn: document.getElementById("login-btn"),
  logoutBtn: document.getElementById("logout-btn"),
  userBadge: document.getElementById("user-badge"),
  userAvatar: document.getElementById("user-avatar"),
  userLogin: document.getElementById("user-login"),
  authNotice: document.getElementById("auth-notice"),
  statusAlert: document.getElementById("status-alert"),
  form: document.getElementById("ticket-form"),
  orgSelect: document.getElementById("organization"),
  projectSelect: document.getElementById("project"),
  appSelect: document.getElementById("application"),
  otherAppWrapper: document.getElementById("other-app-wrapper"),
  otherAppInput: document.getElementById("otherApplication"),
  targetRepoPreview: document.querySelector("#target-repo-preview span"),
  submitBtn: document.getElementById("submit-btn"),
};

function showAlert(type, html) {
  const styles = {
    success: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
    error: "border-rose-500/40 bg-rose-500/10 text-rose-200",
    info: "border-indigo-500/40 bg-indigo-500/10 text-indigo-200",
  };
  els.statusAlert.className = `mt-6 rounded-xl border px-4 py-3.5 text-sm ${styles[type] || styles.info}`;
  els.statusAlert.innerHTML = html;
  els.statusAlert.classList.remove("hidden");
}

function hideAlert() {
  els.statusAlert.classList.add("hidden");
}

function syncAuthUI() {
  const isSignedIn = Boolean(ghToken && ghUser);
  els.loginBtn.classList.toggle("hidden", isSignedIn);
  els.userBadge.classList.toggle("hidden", !isSignedIn);
  els.userBadge.classList.toggle("flex", isSignedIn);
  els.authNotice.classList.toggle("hidden", isSignedIn);
  els.submitBtn.disabled = !isSignedIn;

  if (isSignedIn) {
    els.userAvatar.src = ghUser.avatar_url;
    els.userLogin.textContent = `@${ghUser.login}`;
    const nameInput = document.getElementById("agentName");
    const emailInput = document.getElementById("agentEmail");
    if (!nameInput.value && ghUser.name) nameInput.value = ghUser.name;
    if (!emailInput.value && ghUser.email) emailInput.value = ghUser.email;
  }
}

async function fetchGitHubUser(token) {
  const res = await fetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
    },
  });
  if (!res.ok) throw new Error("Failed to verify GitHub session.");
  return res.json();
}

async function handleOAuthCallback() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const returnedState = params.get("state");
  const error = params.get("error");

  if (!code && !error) return;

  const cleanUrl = `${window.location.origin}${window.location.pathname}`;
  window.history.replaceState({}, document.title, cleanUrl);

  if (error) {
    showAlert("error", `GitHub sign-in was cancelled or denied: <strong>${escapeHtml(error)}</strong>`);
    return;
  }

  const expectedState = sessionStorage.getItem(STATE_STORAGE_KEY);
  sessionStorage.removeItem(STATE_STORAGE_KEY);
  if (!expectedState || returnedState !== expectedState) {
    showAlert("error", "OAuth state mismatch. Please try signing in again.");
    return;
  }

  try {
    showAlert("info", "Completing GitHub sign-in...");
    const tokenRes = await fetch(settings.auth.oauthProxyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || "Token exchange failed.");
    }

    ghToken = tokenData.access_token;
    ghUser = await fetchGitHubUser(ghToken);

    sessionStorage.setItem(TOKEN_STORAGE_KEY, ghToken);
    sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(ghUser));
    hideAlert();
    syncAuthUI();
  } catch (err) {
    showAlert("error", `Sign-in error: ${escapeHtml(err.message)}`);
  }
}

function startGitHubLogin() {
  if (!settings?.auth?.clientId || !settings?.auth?.oauthProxyUrl) {
    showAlert("error", "GitHub OAuth is not configured in <code>settings.json</code>.");
    return;
  }
  const state = crypto.randomUUID();
  sessionStorage.setItem(STATE_STORAGE_KEY, state);

  const redirectUri = `${window.location.origin}${window.location.pathname}`;
  const authUrl = new URL("https://github.com/login/oauth/authorize");
  authUrl.searchParams.set("client_id", settings.auth.clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", settings.auth.scope || "public_repo project");
  authUrl.searchParams.set("state", state);

  window.location.href = authUrl.toString();
}

function logout() {
  ghToken = null;
  ghUser = null;
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  sessionStorage.removeItem(USER_STORAGE_KEY);
  syncAuthUI();
}

function populateDropdowns() {
  els.brandName.textContent = settings.companyName || "Support Intake";

  settings.organizations.forEach((org) => {
    const opt = document.createElement("option");
    opt.value = org.id;
    opt.textContent = org.name;
    els.orgSelect.appendChild(opt);
  });

  if (settings.organizations.length === 1) {
    els.orgSelect.value = settings.organizations[0].id;
  }

  settings.projects.forEach((proj) => {
    const opt = document.createElement("option");
    opt.value = proj.id;
    opt.textContent = proj.name;
    els.projectSelect.appendChild(opt);
  });

  if (settings.projects.length === 1) {
    els.projectSelect.value = settings.projects[0].id;
    handleProjectChange();
  }
}

function syncOtherApplicationInput() {
  const isOther = els.appSelect.value === "Other";
  els.otherAppWrapper.classList.toggle("hidden", !isOther);
  els.otherAppInput.required = isOther;
  if (!isOther) {
    els.otherAppInput.value = "";
  }
}

function handleProjectChange() {
  const selectedProj = settings.projects.find((p) => p.id === els.projectSelect.value);
  els.appSelect.innerHTML = "";

  if (!selectedProj) {
    els.appSelect.disabled = true;
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Select a project first...";
    els.appSelect.appendChild(opt);
    els.targetRepoPreview.textContent = "—";
    syncOtherApplicationInput();
    return;
  }

  els.appSelect.disabled = false;
  const defaultOpt = document.createElement("option");
  defaultOpt.value = "";
  defaultOpt.textContent = "Select application or function...";
  els.appSelect.appendChild(defaultOpt);

  selectedProj.applications.forEach((appName) => {
    const opt = document.createElement("option");
    opt.value = appName;
    opt.textContent = appName;
    els.appSelect.appendChild(opt);
  });

  els.targetRepoPreview.textContent = `${selectedProj.repoOwner}/${selectedProj.repoName}`;
  syncOtherApplicationInput();
}

async function ghRest(path, options = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${ghToken}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `GitHub API error (${res.status})`);
  }
  return data;
}

async function ghGraphQL(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ghToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });
  const payload = await res.json();
  if (!res.ok || payload.errors?.length) {
    throw new Error(payload.errors?.[0]?.message || "GitHub GraphQL error");
  }
  return payload.data;
}

async function addIssueToProjectTriage(projectCfg, issueNodeId) {
  const pv2 = projectCfg.projectV2;
  if (!pv2?.enabled) return null;

  const lookupQuery = `
    query($login: String!, $number: Int!) {
      user(login: $login) {
        projectV2(number: $number) {
          id
          field(name: "${pv2.statusFieldName || "Status"}") {
            ... on ProjectV2SingleSelectField {
              id
              options {
                id
                name
              }
            }
          }
        }
      }
      organization(login: $login) {
        projectV2(number: $number) {
          id
          field(name: "${pv2.statusFieldName || "Status"}") {
            ... on ProjectV2SingleSelectField {
              id
              options {
                id
                name
              }
            }
          }
        }
      }
    }
  `;

  const lookupData = await ghGraphQL(lookupQuery, {
    login: pv2.ownerLogin,
    number: Number(pv2.projectNumber),
  });

  const projectNode = lookupData.organization?.projectV2 || lookupData.user?.projectV2;
  if (!projectNode) {
    throw new Error(`Project #${pv2.projectNumber} not found for ${pv2.ownerLogin}.`);
  }

  const addItemMutation = `
    mutation($projectId: ID!, $contentId: ID!) {
      addProjectV2ItemById(input: { projectId: $projectId, contentId: $contentId }) {
        item {
          id
        }
      }
    }
  `;
  const added = await ghGraphQL(addItemMutation, {
    projectId: projectNode.id,
    contentId: issueNodeId,
  });

  const itemId = added.addProjectV2ItemById?.item?.id;
  const statusField = projectNode.field;
  const triageOption = statusField?.options?.find(
    (o) => o.name.toLowerCase() === (pv2.triageOptionName || "Triage").toLowerCase()
  );

  if (itemId && statusField?.id && triageOption?.id) {
    const setStatusMutation = `
      mutation($projectId: ID!, $itemId: ID!, $fieldId: ID!, $optionId: String!) {
        updateProjectV2ItemFieldValue(
          input: {
            projectId: $projectId
            itemId: $itemId
            fieldId: $fieldId
            value: { singleSelectOptionId: $optionId }
          }
        ) {
          projectV2Item {
            id
          }
        }
      }
    `;
    await ghGraphQL(setStatusMutation, {
      projectId: projectNode.id,
      itemId,
      fieldId: statusField.id,
      optionId: triageOption.id,
    });
    return `Added to Project #${pv2.projectNumber} under **${triageOption.name}**.`;
  }

  return `Added to Project #${pv2.projectNumber} (status field/option matched or defaulted).`;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[m]));
}

async function handleSubmit(e) {
  e.preventDefault();
  if (!ghToken || !ghUser) {
    showAlert("error", "You must be signed in with GitHub to submit a ticket.");
    return;
  }

  const org = settings.organizations.find((o) => o.id === els.orgSelect.value);
  const project = settings.projects.find((p) => p.id === els.projectSelect.value);
  const selectedApp = els.appSelect.value;
  const customApp = els.otherAppInput.value.trim();

  const agentName = document.getElementById("agentName").value.trim();
  const agentEmail = document.getElementById("agentEmail").value.trim();
  const agentPhone = document.getElementById("agentPhone").value.trim();
  const summary = document.getElementById("summary").value.trim();
  const severity = document.getElementById("severity").value;
  const description = document.getElementById("description").value.trim();

  if (!org || !project || !selectedApp) {
    showAlert("error", "Please select an organization, project, and application/function.");
    return;
  }

  if (selectedApp === "Other" && !customApp) {
    showAlert("error", "Please specify the other application or function.");
    els.otherAppInput.focus();
    return;
  }

  const resolvedApplication = selectedApp === "Other" ? `Other: ${customApp}` : selectedApp;

  els.submitBtn.disabled = true;
  els.submitBtn.textContent = "Submitting...";
  hideAlert();

  try {
    const labels = Array.from(
      new Set([
        ...(project.defaultLabels || ["triage"]),
        org.label || `org:${org.id}`,
      ])
    );

    const issueTitle = `[${org.name}] [${resolvedApplication}] ${summary}`;
    const issueBody = [
      `## 1st Line Support Ticket`,
      ``,
      `| Field | Value |`,
      `| --- | --- |`,
      `| **Organization** | ${org.name} (\`${org.label || `org:${org.id}`}\`) |`,
      `| **Project** | ${project.name} |`,
      `| **Application / Function** | ${resolvedApplication} |`,
      `| **Reported Severity** | ${severity} |`,
      `| **Submitted By (GitHub)** | @${ghUser.login} |`,
      `| **Agent Name** | ${agentName} |`,
      `| **Agent Email** | ${agentEmail} |`,
      `| **Agent Phone** | ${agentPhone} |`,
      ``,
      `### Description & Reproduction Steps`,
      description,
    ].join("\n");

    const createdIssue = await ghRest(`/repos/${project.repoOwner}/${project.repoName}/issues`, {
      method: "POST",
      body: JSON.stringify({
        title: issueTitle,
        body: issueBody,
        labels,
      }),
    });

    let boardMessage = "";
    try {
      boardMessage = await addIssueToProjectTriage(project, createdIssue.node_id);
    } catch (boardErr) {
      boardMessage = `Issue created, but project board placement needs attention: ${boardErr.message}`;
    }

    showAlert(
      "success",
      `Ticket created as <a href="${escapeHtml(createdIssue.html_url)}" target="_blank" rel="noopener noreferrer" class="underline font-semibold">#${createdIssue.number}</a> in <code>${escapeHtml(project.repoOwner)}/${escapeHtml(project.repoName)}</code>. ${escapeHtml(boardMessage)}`
    );

    els.form.reset();
    if (settings.organizations.length === 1) {
      els.orgSelect.value = settings.organizations[0].id;
    }
    if (settings.projects.length === 1) {
      els.projectSelect.value = settings.projects[0].id;
      handleProjectChange();
    } else {
      handleProjectChange();
    }
  } catch (err) {
    showAlert("error", `Failed to create ticket: ${escapeHtml(err.message)}`);
  } finally {
    els.submitBtn.disabled = !ghToken;
    els.submitBtn.textContent = "Create Ticket Issue";
  }
}

async function init() {
  try {
    const res = await fetch("./settings.json", { cache: "no-store" });
    if (!res.ok) throw new Error("Could not load settings.json");
    settings = await res.json();
    populateDropdowns();
    await handleOAuthCallback();
    syncAuthUI();
  } catch (err) {
    showAlert("error", `Initialization error: ${escapeHtml(err.message)}`);
  }
}

els.loginBtn.addEventListener("click", startGitHubLogin);
els.logoutBtn.addEventListener("click", logout);
els.projectSelect.addEventListener("change", handleProjectChange);
els.appSelect.addEventListener("change", syncOtherApplicationInput);
els.form.addEventListener("submit", handleSubmit);

init();
