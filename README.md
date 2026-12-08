# support-intake

Open **Issues → New issue → Support request** to submit a request. Select
**my-rides** as the project and **Sidney CWAS** as your organization, then describe
the request. Both dropdowns and the description are required.

Requests remain issues in this repository. The intake workflow adds them to the
configured my-rides GitHub Projects (v2) board and sets **Status** to **Triage**.
It does not create or transfer issues into the my-rides repository.

## Enable project routing

1. On the my-rides project, ensure the single-select **Status** field has an option
   named **Triage**. Configure the board view to group by Status so these requests
   appear in its Triage column.
2. Find the project's node ID with
   `gh project list --owner OWNER --format json` (replace `OWNER` with the GitHub
   user or organization that owns the board). In this repository's
   **Settings → Secrets and variables → Actions → Variables**, create
   `MY_RIDES_PROJECT_ID` with that project's `id` value, not its number or URL.
3. Under **Actions → Secrets**, create `PROJECTS_TOKEN` with a token authorized
   to read the intake issues and write to that project. A classic personal access
   token needs the `project` scope, plus `repo` if this repository is private;
   authorize organization SSO if required. The default `GITHUB_TOKEN` cannot
   access user/organization projects. Use a dedicated account with access only
   to the necessary resources and never put the token in an issue or a file.
4. Enable GitHub Actions in this repository. Submit a support request and check
   the **Triage support request** run, then confirm the issue appears in Triage
   on the my-rides board. If configuration was missing, fix it and re-run the
   failed workflow.

Routing runs only when an issue is opened, so editing an issue will not reset its
current board status. Non-intake issues are ignored. The organization is intake
metadata, not proof of membership or an access-control check.

To add another project or organization, update the form options and the workflow's
allowlisted routing together; do not use issue-provided values as project IDs.
