# Rules

Use these rules when creating or changing designs

- There is only one design file: `figcraft/StudyBot.figcraft`. All designs go in it, on the page they belong to.
- Do not create any other `.figcraft` file in the project, not even for drafts, exports or backups. If a tool needs a temporary file, keep it outside the project and delete it when the work is done.
- If the file is open in FigCraft, make the changes in the open window (`figcraft-cli mcp --attach <port>`) and save there, so the canvas updates by itself. Check for the user's unsaved changes first and do not save over them without asking.
- Never replace the file on disk while it is open in FigCraft. Only ask the user to close it if the open window cannot be reached.
- After a design comment is done, mark it as resolved. Leave it open if any part of it is not done.
