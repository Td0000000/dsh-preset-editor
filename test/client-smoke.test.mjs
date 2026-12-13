// 客户端模块冒烟测试：在 Node VM 中验证 client.js 的模块加载与 slots 注册，
// 并验证编辑态主组件函数可以构造成合法 React 元素。
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientPath = path.resolve(__dirname, "../client.js");

test("client.js：通过 __ModuleLoader__ 加载并注册 settings.section", () => {
  const source = fs.readFileSync(clientPath, "utf8");
  let loaded = null;
  const fakeReact = {
    createElement(type, props, ...children) {
      return { $$typeof: "react.element", type, props: { ...(props || {}), children } };
    },
    useState(init) {
      return [typeof init === "function" ? init() : init, () => {}];
    },
    useEffect() {},
    useCallback(fn) {
      return fn;
    },
    useMemo(fn) {
      return fn();
    },
    useRef(init) {
      return { current: init };
    },
  };

  const sandbox = {
    window: {
      addEventListener() {},
      removeEventListener() {},
      __ModuleLoader__: {
        load(entry) {
          loaded = entry;
        },
      },
    },
    console,
    setTimeout,
    clearTimeout,
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(source, sandbox, { filename: clientPath });

  assert.ok(loaded, "client.js 应调用 window.__ModuleLoader__.load");
  assert.equal(loaded.id, "dsh-preset-editor");
  assert.equal(typeof loaded.factory, "function");

  const mod = loaded.factory((id) => {
    if (id === "react") return fakeReact;
    throw new Error("Unexpected require: " + id);
  });

  assert.equal(mod.name, "dsh-preset-editor");
  assert.deepEqual([...mod.inject], ["slots"]);
  assert.equal(typeof mod.apply, "function");

  const registrations = [];
  const ctx = {
    inject() {},
    slots: {
      inject(slotName, fn) {
        assert.equal(slotName, "settings.section");
        fn();
      },
      register(meta, render) {
        registrations.push({ meta, render });
      },
    },
  };

  mod.apply(ctx);
  assert.equal(registrations.length, 1);
  assert.equal(registrations[0].meta.id, "dsh-preset-editor");
  assert.equal(registrations[0].meta.label(), "预设编辑");

  const rootEl = registrations[0].render();
  assert.equal(rootEl.$$typeof, "react.element");
  assert.equal(typeof rootEl.type, "function");
  const renderedTree = rootEl.type();
  assert.equal(renderedTree.props.className, "dsh-pe");
});

test("DSH 官方插件清单与多语言 detail 文档自检", () => {
  const repoRoot = path.resolve(__dirname, "..");
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));

  assert.equal(pkg.dsh?.manifestVersion, 1);
  assert.equal(pkg.dsh?.bundle?.patch, "./cordis.patch.yml");
  assert.equal(pkg.dsh?.client?.platform, "web");
  assert.equal(pkg.icon, "./icon.svg");
  assert.ok(pkg.repository?.url);
  assert.ok(pkg.engines?.dsh);
  assert.equal(pkg.exports?.["./icon"], "./icon.svg");
  assert.equal(pkg.exports?.["./cordis.patch.yml"], "./cordis.patch.yml");
  assert.equal(pkg.exports?.["./locale/*.json"], "./locale/*.json");

  for (const rel of ["icon.svg", "cordis.patch.yml", "assets/banner.svg", "README.md", "README.en.md", "CHANGELOG.md"]) {
    assert.ok(fs.existsSync(path.join(repoRoot, rel)), `缺少文件: ${rel}`);
  }

  for (const localeFile of ["locale/zh.json", "locale/en.json"]) {
    const loc = JSON.parse(fs.readFileSync(path.join(repoRoot, localeFile), "utf8"));
    assert.ok(typeof loc.meta?.title === "string" && loc.meta.title.length > 0);
    assert.ok(typeof loc.meta?.description === "string" && loc.meta.description.length > 0);
    assert.ok(typeof loc.meta?.detail === "string" && loc.meta.detail.endsWith(".md"));
    assert.ok(fs.existsSync(path.join(repoRoot, loc.meta.detail)), `detail 文档不存在: ${loc.meta.detail}`);
  }
});
