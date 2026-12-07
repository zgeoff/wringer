# Features

Read a feature's file before you drive the feature.

Write this file with `features --markdown --get markdown`. `lint` fails a hand edit.

| Feature         | Summary                                                              | File                                                     |
| --------------- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| browser-driver  | Drive the shop page in a real browser                                | [feature-browser-driver.md](feature-browser-driver.md)   |
| http-driver     | Send HTTP requests to the app and read the answers                   | [feature-http-driver.md](feature-http-driver.md)         |
| db-driver       | Query the app database and read the rows                             | [feature-db-driver.md](feature-db-driver.md)             |
| stream-driver   | Read the app's log lines                                             | [feature-stream-driver.md](feature-stream-driver.md)     |
| terminal-driver | Drive the shop's terminal screen in a pseudo-terminal                | [feature-terminal-driver.md](feature-terminal-driver.md) |
| mcp-driver      | Call the shop's MCP tools to list and place orders                   | [feature-mcp-driver.md](feature-mcp-driver.md)           |
| core            | Run the app, keep each run and its evidence, and report each verdict | [feature-core.md](feature-core.md)                       |
| cli             | Parse the command line and print each envelope                       | [feature-cli.md](feature-cli.md)                         |
| guide           | Print the guide for adding a verify CLI, or one of its topics        | [feature-guide.md](feature-guide.md)                     |
