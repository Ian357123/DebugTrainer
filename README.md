# Debug Trainer
Three easy broken C++ programs and a medium one every day, a hard one every week, and bonus problems, in the style of the AcadNet IS section. A static site with no build step: open `index.html` through any web server.

- `data/days.json` lists the sets, `data/bonus.json` the bonus problems, `data/problems/` holds the problems with tests and solutions.
- `cc/` is a C++17 compiler (Clang, from [@yowasp/clang](https://github.com/YoWASP/clang)) that runs in the browser.
- Progress is kept in the visitor's own browser.
