# StudyBot

**StudyBot** is an AI study assistant web app built for students to provide them with a standard chat inerface for learning with LLMS and it automates the making of their assignments and makes sure that they bypass the AI detectors.

# Guidline

Follow these guidelines when working inside this project:

- Read the rules from `.agents/rules` before writing any code. These rules are written by the team and are specific to this project. Make sure to follow these.
- If the user tells you write some something check if it can fall in under any dir present in `docs` then create an markdown file there, otherwise create a new dir and write it there.
- After finishing any code work in the project, format the whole codebase with Prettier by running this from the `web` dir:

  ```bash
  pnpm dlx prettier@3 --write . '!pnpm-lock.yaml'
  ```
