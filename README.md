# Bug Gym
Three broken C++ programs a day, easy to hard, in the style of the AcadNet IS section. A static site with no build step: open `index.html` through any web server.

- `data/days.json` lists the sets, `data/problems/` holds the problems with tests and solutions.
- `cc/` is a C++17 compiler (Clang, from [@yowasp/clang](https://github.com/YoWASP/clang)) that runs in the browser.
- Progress is kept in the visitor's own browser.
