# Project conventions

- Use descriptive `snake_case` for project-owned variables, ordinary functions, and props.
- Use `PascalCase` for classes and frontend components.
- Use `useCamelCase` for React custom hooks so Rules of Hooks tooling remains sound.
- Group frontend components by purpose or feature.
- Treat lint warnings as errors and keep lint output clean.
- Do not create unused files.
- Move only genuinely superseded existing files to `review/retired/<YYYY-MM-DD>/` so they can be reviewed. Do not create placeholder retirement directories.
