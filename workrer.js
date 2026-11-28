var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// ../../node_modules/hono/dist/http-exception.js
var HTTPException = class extends Error {
  static {
    __name(this, "HTTPException");
  }
  res;
  status;
  /**
  * Creates an instance of `HTTPException`.
  * @param status - HTTP status code for the exception. Defaults to 500.
  * @param options - Additional options for the exception.
  */
  constructor(status = 500, options) {
    super(options?.message, { cause: options?.cause });
    this.res = options?.res;
    this.status = status;
  }
  /**
  * Returns the response object associated with the exception.
  * If a response object is not provided, a new response is created with the error message and status code.
  * @returns The response object.
  */
  getResponse() {
    if (this.res) return new Response(this.res.body, {
      status: this.status,
      headers: this.res.headers
    });
    return new Response(this.message, { status: this.status });
  }
};

// ../../node_modules/hono/dist/request/constants.js
var GET_MATCH_RESULT = /* @__PURE__ */ Symbol();

// ../../node_modules/hono/dist/utils/buffer.js
var bufferToFormData = /* @__PURE__ */ __name((arrayBuffer, contentType) => {
  return new Response(arrayBuffer, { headers: { "Content-Type": contentType.replace(/^[^;]+/, (mediaType) => mediaType.toLowerCase()) } }).formData();
}, "bufferToFormData");

// ../../node_modules/hono/dist/utils/body.js
var MAX_NESTED_OBJECTS = 1e4;
var isRawRequest = /* @__PURE__ */ __name((request) => "headers" in request, "isRawRequest");
var parseBody = /* @__PURE__ */ __name(async (request, options = /* @__PURE__ */ Object.create(null)) => {
  const { all = false, dot = false } = options;
  const mediaType = (isRawRequest(request) ? request.headers : request.raw.headers).get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (mediaType === "multipart/form-data" || mediaType === "application/x-www-form-urlencoded") return parseFormData(request, {
    all,
    dot
  });
  return {};
}, "parseBody");
async function parseFormData(request, options) {
  if (!isRawRequest(request) && request.bodyCache.formData) return convertFormDataToBodyData(await request.bodyCache.formData, options);
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const arrayBuffer = await request.arrayBuffer();
  const formDataPromise = bufferToFormData(arrayBuffer, headers.get("Content-Type") || "");
  if (!isRawRequest(request)) request.bodyCache.formData = formDataPromise;
  const formData = await formDataPromise;
  if (formData) return convertFormDataToBodyData(formData, options);
  return {};
}
__name(parseFormData, "parseFormData");
function convertFormDataToBodyData(formData, options) {
  const form = /* @__PURE__ */ Object.create(null);
  const nestingState = { count: 0 };
  formData.forEach((value, key) => {
    if (!(options.all || key.endsWith("[]"))) form[key] = value;
    else handleParsingAllValues(form, key, value);
  });
  if (options.dot) Object.entries(form).forEach(([key, value]) => {
    if (key.includes(".")) {
      handleParsingNestedValues(form, key, value, nestingState);
      delete form[key];
    }
  });
  return form;
}
__name(convertFormDataToBodyData, "convertFormDataToBodyData");
var handleParsingAllValues = /* @__PURE__ */ __name((form, key, value) => {
  if (form[key] !== void 0) {
    if (Array.isArray(form[key])) form[key].push(value);
    else form[key] = [form[key], value];
  } else if (!key.endsWith("[]")) form[key] = value;
  else form[key] = [value];
}, "handleParsingAllValues");
var handleParsingNestedValues = /* @__PURE__ */ __name((form, key, value, state) => {
  if (/(?:^|\.)(?:__proto__|constructor\.prototype)\./.test(key)) return;
  let nestedForm = form;
  const keys = key.split(".", 34);
  if (keys.length > 33) throwNestingLimitExceeded();
  keys.forEach((key2, index) => {
    if (index === keys.length - 1) nestedForm[key2] = value;
    else {
      if (!nestedForm[key2] || typeof nestedForm[key2] !== "object" || Array.isArray(nestedForm[key2]) || nestedForm[key2] instanceof File) {
        if (state.count++ >= MAX_NESTED_OBJECTS) throwNestingLimitExceeded();
        nestedForm[key2] = /* @__PURE__ */ Object.create(null);
      }
      nestedForm = nestedForm[key2];
    }
  });
}, "handleParsingNestedValues");
var throwNestingLimitExceeded = /* @__PURE__ */ __name(() => {
  throw new Error("Nesting limit exceeded");
}, "throwNestingLimitExceeded");

// ../../node_modules/hono/dist/utils/url.js
var splitPath = /* @__PURE__ */ __name((path) => {
  const paths = path.split("/");
  if (paths[0] === "") paths.shift();
  return paths;
}, "splitPath");
var splitRoutingPath = /* @__PURE__ */ __name((routePath2) => {
  const { groups, path } = extractGroupsFromPath(routePath2);
  const paths = splitPath(path);
  return replaceGroupMarks(paths, groups);
}, "splitRoutingPath");
var extractGroupsFromPath = /* @__PURE__ */ __name((path) => {
  const groups = [];
  path = path.replace(/\{[^}]+\}/g, (match2, index) => {
    const mark = `@${index}`;
    groups.push([mark, match2]);
    return mark;
  });
  return {
    groups,
    path
  };
}, "extractGroupsFromPath");
var replaceGroupMarks = /* @__PURE__ */ __name((paths, groups) => {
  for (let i = groups.length - 1; i >= 0; i--) {
    const [mark] = groups[i];
    for (let j = paths.length - 1; j >= 0; j--) if (paths[j].includes(mark)) {
      paths[j] = paths[j].replace(mark, groups[i][1]);
      break;
    }
  }
  return paths;
}, "replaceGroupMarks");
var patternCache = {};
var getPattern = /* @__PURE__ */ __name((label, next) => {
  if (label === "*") return "*";
  const match2 = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match2) {
    const cacheKey = `${label}#${next}`;
    if (!patternCache[cacheKey]) {
      if (match2[2]) patternCache[cacheKey] = next && next[0] !== ":" && next[0] !== "*" ? [
        cacheKey,
        match2[1],
        new RegExp(`^${match2[2]}(?=/${next})`)
      ] : [
        label,
        match2[1],
        new RegExp(`^${match2[2]}$`)
      ];
      else patternCache[cacheKey] = [
        label,
        match2[1],
        true
      ];
    }
    return patternCache[cacheKey];
  }
  return null;
}, "getPattern");
var tryDecode = /* @__PURE__ */ __name((str2, decoder) => {
  try {
    return decoder(str2);
  } catch {
    return str2.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match2) => {
      try {
        return decoder(match2);
      } catch {
        return match2;
      }
    });
  }
}, "tryDecode");
var decodeURIWithPreservedPercent = /* @__PURE__ */ __name((value) => decodeURI(value.includes("%25") ? value.replace(/%25/g, "%2525") : value), "decodeURIWithPreservedPercent");
var getPath = /* @__PURE__ */ __name((request) => {
  const url = request.url;
  const start = url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (; i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const hashIndex = url.indexOf("#", i);
      const end = queryIndex === -1 ? hashIndex === -1 ? void 0 : hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex);
      const path = url.slice(start, end);
      const decoded = tryDecode(path, decodeURIWithPreservedPercent);
      if (/%(?![0-9A-Fa-f]{2})/.test(path)) {
        const rewritten = new URL("http://localhost");
        rewritten.pathname = decoded.replace(/[\\\t\n\r]/g, encodeURIComponent);
        if (tryDecode(rewritten.pathname, decodeURIWithPreservedPercent) !== decoded) return tryDecode(path.replace(/%(?![0-9A-Fa-f]{2})/g, "%25"), decodeURIWithPreservedPercent);
      }
      return decoded;
    } else if (charCode === 63 || charCode === 35) break;
  }
  return url.slice(start, i);
}, "getPath");
var getPathNoStrict = /* @__PURE__ */ __name((request) => {
  const result = getPath(request);
  return result.length > 1 && result.at(-1) === "/" ? result.slice(0, -1) : result;
}, "getPathNoStrict");
var mergePath = /* @__PURE__ */ __name((base, sub, ...rest) => {
  if (rest.length) sub = mergePath(sub, ...rest);
  return `${base?.[0] === "/" ? "" : "/"}${base}${sub === "/" ? "" : `${base?.at(-1) === "/" ? "" : "/"}${sub?.[0] === "/" ? sub.slice(1) : sub}`}`;
}, "mergePath");
var checkOptionalParameter = /* @__PURE__ */ __name((path) => {
  if (path.charCodeAt(path.length - 1) !== 63 || !path.includes(":")) return null;
  const segments = path.split("/");
  const results = [];
  let basePath = "";
  segments.forEach((segment) => {
    if (segment !== "" && !/\:/.test(segment)) basePath += "/" + segment;
    else if (/\:/.test(segment)) {
      if (segment.charCodeAt(segment.length - 1) === 63) {
        if (results.length === 0 && basePath === "") results.push("/");
        else results.push(basePath);
        const optionalSegment = segment.slice(0, -1);
        basePath += "/" + optionalSegment;
        results.push(basePath);
      } else basePath += "/" + segment;
    }
  });
  return results.filter((v, i, a) => a.indexOf(v) === i);
}, "checkOptionalParameter");
var tryDecodeURIComponent = /* @__PURE__ */ __name((str2) => str2.indexOf("%") !== -1 ? tryDecode(str2, decodeURIComponent_) : str2, "tryDecodeURIComponent");
var _decodeURI = /* @__PURE__ */ __name((value) => {
  if (value.indexOf("+") !== -1) value = value.replace(/\+/g, " ");
  return tryDecodeURIComponent(value);
}, "_decodeURI");
var _getQueryParam = /* @__PURE__ */ __name((url, key, multiple) => {
  const hashIndex = url.indexOf("#", 8);
  if (hashIndex !== -1) url = url.slice(0, hashIndex);
  let encoded;
  if (!multiple && key && !/[%+&=]/.test(key)) {
    const queryIndex = url.indexOf("?", 8);
    let keyIndex2 = queryIndex;
    if (keyIndex2 === -1) return;
    if (!url.startsWith(key, keyIndex2 + 1)) keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    while (keyIndex2 !== -1) {
      const trailingKeyCode = url.charCodeAt(keyIndex2 + key.length + 1);
      if (trailingKeyCode === 61 || trailingKeyCode === 38 || isNaN(trailingKeyCode)) {
        if (keyIndex2 > queryIndex && /(?:^|&)[^=&]*[%+]/.test(url.slice(queryIndex + 1, keyIndex2))) break;
        if (trailingKeyCode === 61) {
          const valueIndex = keyIndex2 + key.length + 2;
          const endIndex = url.indexOf("&", valueIndex);
          return _decodeURI(url.slice(valueIndex, endIndex === -1 ? void 0 : endIndex));
        }
        return "";
      }
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    encoded = /[%+]/.test(url);
    if (!encoded) return;
  }
  const results = /* @__PURE__ */ Object.create(null);
  encoded ??= /[%+]/.test(url);
  let keyIndex = url.indexOf("?", 8);
  while (keyIndex !== -1) {
    const nextKeyIndex = url.indexOf("&", keyIndex + 1);
    let valueIndex = url.indexOf("=", keyIndex);
    if (valueIndex > nextKeyIndex && nextKeyIndex !== -1) valueIndex = -1;
    let name = url.slice(keyIndex + 1, valueIndex === -1 ? nextKeyIndex === -1 ? void 0 : nextKeyIndex : valueIndex);
    if (encoded) name = _decodeURI(name);
    keyIndex = nextKeyIndex;
    if (name === "") continue;
    let value;
    if (valueIndex === -1) value = "";
    else {
      value = url.slice(valueIndex + 1, nextKeyIndex === -1 ? void 0 : nextKeyIndex);
      if (encoded) value = _decodeURI(value);
    }
    if (multiple) {
      if (!(results[name] && Array.isArray(results[name]))) results[name] = [];
      results[name].push(value);
    } else results[name] ??= value;
  }
  return key ? results[key] : results;
}, "_getQueryParam");
var getQueryParam = _getQueryParam;
var getQueryParams = /* @__PURE__ */ __name((url, key) => {
  return _getQueryParam(url, key, true);
}, "getQueryParams");
var decodeURIComponent_ = decodeURIComponent;

// ../../node_modules/hono/dist/request.js
var HonoRequest = class {
  static {
    __name(this, "HonoRequest");
  }
  /**
  * `.raw` can get the raw Request object.
  *
  * @see {@link https://hono.dev/docs/api/request#raw}
  *
  * @example
  * ```ts
  * // For Cloudflare Workers
  * app.post('/', async (c) => {
  *   const metadata = c.req.raw.cf?.hostMetadata?
  *   ...
  * })
  * ```
  */
  raw;
  #validatedData;
  #matchResult;
  routeIndex = 0;
  /**
  * `.path` can get the pathname of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#path}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const pathname = c.req.path // `/about/me`
  * })
  * ```
  */
  path;
  bodyCache = {};
  constructor(request, path = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path;
    this.#matchResult = matchResult;
  }
  param(key) {
    return key ? this.#getDecodedParam(key) : this.#getAllDecodedParams();
  }
  #getDecodedParam(key) {
    const paramKey = this.#matchResult[0][this.routeIndex]?.[1][key];
    const param = this.#getParamValue(paramKey);
    return param && tryDecodeURIComponent(param);
  }
  #getAllDecodedParams() {
    const decoded = {};
    const keys = Object.keys(this.#matchResult[0][this.routeIndex]?.[1] ?? {});
    for (const key of keys) {
      const value = this.#getParamValue(this.#matchResult[0][this.routeIndex][1][key]);
      if (value !== void 0) decoded[key] = tryDecodeURIComponent(value);
    }
    return decoded;
  }
  #getParamValue(paramKey) {
    return this.#matchResult[1] ? this.#matchResult[1][paramKey] : paramKey;
  }
  query(key) {
    return getQueryParam(this.url, key);
  }
  queries(key) {
    return getQueryParams(this.url, key);
  }
  header(name) {
    if (name) return this.raw.headers.get(name) ?? void 0;
    const headerData = /* @__PURE__ */ Object.create(null);
    this.raw.headers.forEach((value, key) => {
      headerData[key] = value;
    });
    return headerData;
  }
  async parseBody(options) {
    return parseBody(this, options);
  }
  #cachedBody = /* @__PURE__ */ __name((key) => {
    const { bodyCache, raw: raw2 } = this;
    const cachedBody = bodyCache[key];
    if (cachedBody) return cachedBody;
    for (const anyCachedKey in bodyCache) return bodyCache[anyCachedKey].then((body) => {
      if (anyCachedKey === "json") body = JSON.stringify(body);
      const contentType = anyCachedKey === "formData" ? void 0 : raw2.headers.get("content-type");
      return new Response(body, { headers: contentType ? { "Content-Type": contentType } : void 0 })[key]();
    });
    return bodyCache[key] = raw2[key]();
  }, "#cachedBody");
  /**
  * `.json()` can parse Request body of type `application/json`
  *
  * @see {@link https://hono.dev/docs/api/request#json}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.json()
  * })
  * ```
  */
  json() {
    return this.#cachedBody("text").then((text) => JSON.parse(text));
  }
  /**
  * `.text()` can parse Request body of type `text/plain`
  *
  * @see {@link https://hono.dev/docs/api/request#text}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.text()
  * })
  * ```
  */
  text() {
    return this.#cachedBody("text");
  }
  /**
  * `.arrayBuffer()` parse Request body as an `ArrayBuffer`
  *
  * @see {@link https://hono.dev/docs/api/request#arraybuffer}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.arrayBuffer()
  * })
  * ```
  */
  arrayBuffer() {
    return this.#cachedBody("arrayBuffer");
  }
  /**
  * `.bytes()` parses the request body as a `Uint8Array`.
  *
  * @see {@link https://hono.dev/docs/api/request#bytes}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.bytes()
  * })
  * ```
  */
  bytes() {
    return this.#cachedBody("arrayBuffer").then((buffer) => new Uint8Array(buffer));
  }
  /**
  * Parses the request body as a `Blob`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.blob();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#blob
  */
  blob() {
    return this.#cachedBody("blob");
  }
  /**
  * Parses the request body as `FormData`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.formData();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#formdata
  */
  formData() {
    return this.#cachedBody("formData");
  }
  /**
  * Adds validated data to the request.
  *
  * @param target - The target of the validation.
  * @param data - The validated data to add.
  */
  addValidatedData(target, data) {
    (this.#validatedData ??= {})[target] = data;
  }
  valid(target) {
    return this.#validatedData?.[target];
  }
  /**
  * `.url` can get the request url strings.
  *
  * @see {@link https://hono.dev/docs/api/request#url}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const url = c.req.url // `http://localhost:8787/about/me`
  *   ...
  * })
  * ```
  */
  get url() {
    return this.raw.url;
  }
  /**
  * `.method` can get the method name of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#method}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const method = c.req.method // `GET`
  * })
  * ```
  */
  get method() {
    return this.raw.method;
  }
  get [GET_MATCH_RESULT]() {
    return this.#matchResult;
  }
  /**
  * `.matchedRoutes` can return a matched route in the handler
  *
  * @deprecated
  *
  * Use matchedRoutes helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#matchedroutes}
  *
  * @example
  * ```ts
  * app.use('*', async function logger(c, next) {
  *   await next()
  *   c.req.matchedRoutes.forEach(({ handler, method, path }, i) => {
  *     const name = handler.name || (handler.length < 2 ? '[handler]' : '[middleware]')
  *     console.log(
  *       method,
  *       ' ',
  *       path,
  *       ' '.repeat(Math.max(10 - path.length, 0)),
  *       name,
  *       i === c.req.routeIndex ? '<- respond from here' : ''
  *     )
  *   })
  * })
  * ```
  */
  get matchedRoutes() {
    return this.#matchResult[0].map(([[, route]]) => route);
  }
  /**
  * `.routePath` can retrieve the path registered within the handler
  *
  * @deprecated
  *
  * Use routePath helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#routepath}
  *
  * @example
  * ```ts
  * app.get('/posts/:id', (c) => {
  *   return c.json({ path: c.req.routePath })
  * })
  * ```
  */
  get routePath() {
    return this.#matchResult[0].map(([[, route]]) => route)[this.routeIndex].path;
  }
};

// ../../node_modules/hono/dist/utils/html.js
var HtmlEscapedCallbackPhase = {
  Stringify: 1,
  BeforeStream: 2,
  Stream: 3
};
var raw = /* @__PURE__ */ __name((value, callbacks) => {
  const escapedString = new String(value);
  escapedString.isEscaped = true;
  escapedString.callbacks = callbacks;
  return escapedString;
}, "raw");
var resolveCallback = /* @__PURE__ */ __name(async (str2, phase, preserveCallbacks, context, buffer) => {
  if (typeof str2 === "object" && !(str2 instanceof String)) {
    if (!(str2 instanceof Promise)) str2 = str2.toString();
    if (str2 instanceof Promise) str2 = await str2;
  }
  const callbacks = str2.callbacks;
  if (!callbacks?.length) return Promise.resolve(str2);
  if (buffer) buffer[0] += str2;
  else buffer = [str2];
  const resStr = Promise.all(callbacks.map((c) => c({
    phase,
    buffer,
    context
  }))).then((res) => Promise.all(res.filter(Boolean).map((str3) => resolveCallback(str3, phase, false, context, buffer))).then(() => buffer[0]));
  if (preserveCallbacks) return raw(await resStr, callbacks);
  else return resStr;
}, "resolveCallback");

// ../../node_modules/hono/dist/context.js
var TEXT_PLAIN = "text/plain; charset=UTF-8";
var setDefaultContentType = /* @__PURE__ */ __name((contentType, headers) => {
  return {
    "Content-Type": contentType,
    ...headers
  };
}, "setDefaultContentType");
var createResponseInstance = /* @__PURE__ */ __name((body, init) => new Response(body, init), "createResponseInstance");
var Context = class {
  static {
    __name(this, "Context");
  }
  #rawRequest;
  #req;
  /**
  * `.env` can get bindings (environment variables, secrets, KV namespaces, D1 database, R2 bucket etc.) in Cloudflare Workers.
  *
  * @see {@link https://hono.dev/docs/api/context#env}
  *
  * @example
  * ```ts
  * // Environment object for Cloudflare Workers
  * app.get('*', async c => {
  *   const counter = c.env.COUNTER
  * })
  * ```
  */
  env = {};
  #var;
  finalized = false;
  /**
  * `.error` can get the error object from the middleware if the Handler throws an error.
  *
  * @see {@link https://hono.dev/docs/api/context#error}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   await next()
  *   if (c.error) {
  *     // do something...
  *   }
  * })
  * ```
  */
  error;
  #status;
  #executionCtx;
  #res;
  #layout;
  #renderer;
  #notFoundHandler;
  #preparedHeaders;
  #matchResult;
  #path;
  /**
  * Creates an instance of the Context class.
  *
  * @param req - The Request object.
  * @param options - Optional configuration options for the context.
  */
  constructor(req, options) {
    this.#rawRequest = req;
    if (options) {
      this.#executionCtx = options.executionCtx;
      this.env = options.env;
      this.#notFoundHandler = options.notFoundHandler;
      this.#path = options.path;
      this.#matchResult = options.matchResult;
    }
  }
  /**
  * `.req` is the instance of {@link HonoRequest}.
  */
  get req() {
    this.#req ??= new HonoRequest(this.#rawRequest, this.#path, this.#matchResult);
    return this.#req;
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#event}
  * The FetchEvent associated with the current request.
  *
  * @throws Will throw an error if the context does not have a FetchEvent.
  */
  get event() {
    if (this.#executionCtx && "respondWith" in this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no FetchEvent");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#executionctx}
  * The ExecutionContext associated with the current request.
  *
  * @throws Will throw an error if the context does not have an ExecutionContext.
  */
  get executionCtx() {
    if (this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no ExecutionContext");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#res}
  * The Response object for the current request.
  */
  get res() {
    return this.#res ||= createResponseInstance(null, { headers: this.#preparedHeaders ??= new Headers() });
  }
  /**
  * Sets the Response object for the current request.
  *
  * @param _res - The Response object to set.
  */
  set res(_res) {
    if (this.#res && _res) {
      _res = createResponseInstance(_res.body, _res);
      for (const [k, v] of this.#res.headers.entries()) {
        if (k === "content-type") continue;
        if (k === "set-cookie") {
          const cookies = this.#res.headers.getSetCookie();
          _res.headers.delete("set-cookie");
          for (const cookie of cookies) _res.headers.append("set-cookie", cookie);
        } else _res.headers.set(k, v);
      }
    }
    this.#res = _res;
    this.finalized = true;
  }
  /**
  * `.render()` can create a response within a layout.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   return c.render('Hello!')
  * })
  * ```
  */
  render = /* @__PURE__ */ __name((...args) => {
    this.#renderer ??= (content) => this.html(content);
    return this.#renderer(...args);
  }, "render");
  /**
  * Sets the layout for the response.
  *
  * @param layout - The layout to set.
  * @returns The layout function.
  */
  setLayout = /* @__PURE__ */ __name((layout) => this.#layout = layout, "setLayout");
  /**
  * Gets the current layout for the response.
  *
  * @returns The current layout function.
  */
  getLayout = /* @__PURE__ */ __name(() => this.#layout, "getLayout");
  /**
  * `.setRenderer()` can set the layout in the custom middleware.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```tsx
  * app.use('*', async (c, next) => {
  *   c.setRenderer((content) => {
  *     return c.html(
  *       <html>
  *         <body>
  *           <p>{content}</p>
  *         </body>
  *       </html>
  *     )
  *   })
  *   await next()
  * })
  * ```
  */
  setRenderer = /* @__PURE__ */ __name((renderer) => {
    this.#renderer = renderer;
  }, "setRenderer");
  /**
  * `.header()` can set headers.
  *
  * @see {@link https://hono.dev/docs/api/context#header}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *
  *   // Append multiple headers using the append option (e.g. Vary)
  *   c.header('Vary', 'Accept-Encoding', { append: true })
  *   c.header('Vary', 'User-Agent', { append: true })
  *
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  header = /* @__PURE__ */ __name((name, value, options) => {
    if (this.finalized && !this.#res.bodyUsed) this.#res = createResponseInstance(this.#res.body, this.#res);
    const headers = this.#res ? this.#res.headers : this.#preparedHeaders ??= new Headers();
    if (value === void 0) headers.delete(name);
    else if (options?.append) headers.append(name, value);
    else headers.set(name, value);
  }, "header");
  status = /* @__PURE__ */ __name((status) => {
    this.#status = status;
  }, "status");
  /**
  * `.set()` can set the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   c.set('message', 'Hono is hot!!')
  *   await next()
  * })
  * ```
  */
  set = /* @__PURE__ */ __name((key, value) => {
    this.#var ??= /* @__PURE__ */ new Map();
    this.#var.set(key, value);
  }, "set");
  /**
  * `.get()` can use the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   const message = c.get('message')
  *   return c.text(`The message is "${message}"`)
  * })
  * ```
  */
  get = /* @__PURE__ */ __name((key) => {
    return this.#var ? this.#var.get(key) : void 0;
  }, "get");
  /**
  * `.var` can access the value of a variable.
  *
  * @see {@link https://hono.dev/docs/api/context#var}
  *
  * @example
  * ```ts
  * const result = c.var.client.oneMethod()
  * ```
  */
  get var() {
    if (!this.#var) return {};
    return Object.fromEntries(this.#var);
  }
  #newResponse(data, arg, headers) {
    let responseHeaders = this.#res ? new Headers(this.#res.headers) : this.#preparedHeaders;
    if (typeof arg === "object" && arg.headers) {
      responseHeaders ??= new Headers();
      for (const [key, value] of new Headers(arg.headers)) if (key === "set-cookie") responseHeaders.append(key, value);
      else responseHeaders.set(key, value);
    }
    if (headers) {
      if (!responseHeaders) {
        let count = 0;
        for (const k in headers) if (++count > 1 || typeof headers[k] !== "string") {
          responseHeaders = new Headers();
          break;
        }
      }
      if (responseHeaders) for (const k in headers) {
        const v = headers[k];
        if (typeof v === "string") responseHeaders.set(k, v);
        else {
          responseHeaders.delete(k);
          for (const v2 of v) responseHeaders.append(k, v2);
        }
      }
    }
    const status = typeof arg === "number" ? arg : arg?.status ?? this.#status;
    return createResponseInstance(data, {
      status,
      headers: responseHeaders ?? headers
    });
  }
  newResponse = /* @__PURE__ */ __name((...args) => this.#newResponse(...args), "newResponse");
  /**
  * `.body()` can return the HTTP response.
  * You can set headers with `.header()` and set HTTP status code with `.status`.
  * This can also be set in `.text()`, `.json()` and so on.
  *
  * @see {@link https://hono.dev/docs/api/context#body}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *   // Set HTTP status code
  *   c.status(201)
  *
  *   // Return the response body
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  body = /* @__PURE__ */ __name((data, arg, headers) => this.#newResponse(data, arg, headers), "body");
  /**
  * `.text()` can render text as `Content-Type:text/plain`.
  *
  * @see {@link https://hono.dev/docs/api/context#text}
  *
  * @example
  * ```ts
  * app.get('/say', (c) => {
  *   return c.text('Hello!')
  * })
  * ```
  */
  text = /* @__PURE__ */ __name((text, arg, headers) => {
    return !this.#preparedHeaders && !this.#status && !arg && !headers && !this.finalized ? new Response(text) : this.#newResponse(text, arg, setDefaultContentType(TEXT_PLAIN, headers));
  }, "text");
  /**
  * `.json()` can render JSON as `Content-Type:application/json`.
  *
  * @see {@link https://hono.dev/docs/api/context#json}
  *
  * @example
  * ```ts
  * app.get('/api', (c) => {
  *   return c.json({ message: 'Hello!' })
  * })
  * ```
  */
  json = /* @__PURE__ */ __name((object, arg, headers) => {
    return this.#newResponse(JSON.stringify(object), arg, setDefaultContentType("application/json", headers));
  }, "json");
  html = /* @__PURE__ */ __name((html, arg, headers) => {
    const res = /* @__PURE__ */ __name((html2) => this.#newResponse(html2, arg, setDefaultContentType("text/html; charset=UTF-8", headers)), "res");
    return typeof html === "object" ? resolveCallback(html, HtmlEscapedCallbackPhase.Stringify, false, {}).then(res) : res(html);
  }, "html");
  /**
  * `.redirect()` can Redirect, default status code is 302.
  *
  * @see {@link https://hono.dev/docs/api/context#redirect}
  *
  * @example
  * ```ts
  * app.get('/redirect', (c) => {
  *   return c.redirect('/')
  * })
  * app.get('/redirect-permanently', (c) => {
  *   return c.redirect('/', 301)
  * })
  * ```
  */
  redirect = /* @__PURE__ */ __name((location, status) => {
    const locationString = String(location);
    this.header("Location", !/[^\x00-\xFF]/.test(locationString) ? locationString : encodeURI(locationString));
    return this.newResponse(null, status ?? 302);
  }, "redirect");
  /**
  * `.notFound()` can return the Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/context#notfound}
  *
  * @example
  * ```ts
  * app.get('/notfound', (c) => {
  *   return c.notFound()
  * })
  * ```
  */
  notFound = /* @__PURE__ */ __name(() => {
    this.#notFoundHandler ??= () => createResponseInstance();
    return this.#notFoundHandler(this);
  }, "notFound");
};

// ../../node_modules/hono/dist/compose.js
var compose = /* @__PURE__ */ __name((middleware, onError, onNotFound) => {
  return (context, next) => {
    let index = -1;
    return dispatch(0);
    async function dispatch(i) {
      if (i <= index) throw new Error("next() called multiple times");
      index = i;
      let res;
      let isError = false;
      let handler;
      if (middleware[i]) {
        handler = middleware[i][0][0];
        context.req.routeIndex = i;
      } else handler = i === middleware.length && next || void 0;
      if (handler) try {
        res = await handler(context, () => dispatch(i + 1));
      } catch (err) {
        if (err instanceof Error && onError) {
          context.error = err;
          res = await onError(err, context);
          isError = true;
        } else throw err;
      }
      else if (context.finalized === false && onNotFound) res = await onNotFound(context);
      if (res && (context.finalized === false || isError)) context.res = res;
      return context;
    }
    __name(dispatch, "dispatch");
  };
}, "compose");

// ../../node_modules/hono/dist/helper/route/index.js
var matchedRoutes = /* @__PURE__ */ __name((c) => c.req[GET_MATCH_RESULT][0].map(([[, route]]) => route), "matchedRoutes");
var routePath = /* @__PURE__ */ __name((c, index) => matchedRoutes(c).at(index ?? c.req.routeIndex)?.path ?? "", "routePath");

// ../../node_modules/hono/dist/router.js
var METHODS = [
  "get",
  "post",
  "put",
  "delete",
  "options",
  "patch",
  "query"
];
var MESSAGE_MATCHER_IS_ALREADY_BUILT = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {
  static {
    __name(this, "UnsupportedPathError");
  }
};

// ../../node_modules/hono/dist/utils/constants.js
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";

// ../../node_modules/hono/dist/utils/mount.js
var countTrailingSlashes = /* @__PURE__ */ __name((path) => {
  let index = path.length;
  while (index > 0 && path.charCodeAt(index - 1) === 47) index--;
  return path.length - index;
}, "countTrailingSlashes");
var getPathPrefixLength = /* @__PURE__ */ __name((c, pathPrefix, routePath2) => {
  if (!/[:*]/.test(pathPrefix)) return pathPrefix.length;
  const path = c.req.path;
  const matchResult = c.req[GET_MATCH_RESULT];
  const paramNames = /* @__PURE__ */ new Set();
  let length = 0;
  for (const part of splitRoutingPath(pathPrefix)) {
    if (part[0] === ":" && part.endsWith("}?")) throw new Error(`mount(): Optional regular expression parameters are not supported in "${routePath2}".`);
    const pattern = getPattern(part);
    if (pattern && pattern !== "*") {
      const name = pattern[1];
      if (paramNames.has(name)) throw new Error(`mount(): Duplicate path parameter "${name}" in "${routePath2}".`);
      paramNames.add(name);
    }
    if (pattern && pattern !== "*" && pattern[2] !== true) {
      const value = matchResult.length === 2 ? matchResult[1][matchResult[0][c.req.routeIndex][1][pattern[1]]] : matchResult[0][c.req.routeIndex][1][pattern[1]];
      length += value.length + 1;
    } else if (pattern || part.endsWith("*")) {
      const end = path.indexOf("/", length + 1);
      length = end === -1 ? path.length : end;
    } else length += part.length + 1;
  }
  return length;
}, "getPathPrefixLength");
var createMountedRequest = /* @__PURE__ */ __name((c, pathPrefix, routePath2) => {
  if (/[^/]\*$/.test(routePath2)) throw new Error(`mount(): Wildcard must follow "/" in "${routePath2}".`);
  const prefixLength = getPathPrefixLength(c, pathPrefix, routePath2);
  const path = c.req.path.slice(prefixLength) || "/";
  if (prefixLength > c.req.path.length || path[0] !== "/" || /\/(?:\.|%2e){1,2}(?:\/|$)/i.test(path)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawUrl = c.req.raw.url;
  if (/^[^/?#]*\/\/[^/?#\\]*[?#\\]/.test(rawUrl)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawPathEnd = rawUrl.search(/[?#]/);
  const rawTrailingSlashes = countTrailingSlashes(rawPathEnd === -1 ? rawUrl : rawUrl.slice(0, rawPathEnd));
  if (rawTrailingSlashes > 1 && countTrailingSlashes(c.req.path) === rawTrailingSlashes - 1) throw new HTTPException(400, { message: "Invalid mounted path" });
  const url = new URL(rawUrl);
  url.pathname = path.replace(/[\\\t\n\r]/g, encodeURIComponent);
  if (path.includes("%")) {
    let decoded;
    try {
      decoded = decodeURI(path);
    } catch {
    }
    if (decoded === void 0) {
      if (tryDecode(url.pathname, (value) => decodeURI(value.replace(/%25/g, "%2525"))) !== path) throw new HTTPException(400, { message: "Invalid mounted path" });
    }
  }
  return new Request(url, c.req.raw);
}, "createMountedRequest");

// ../../node_modules/hono/dist/hono-base.js
var notFoundHandler = /* @__PURE__ */ __name((c) => {
  return c.text("404 Not Found", 404);
}, "notFoundHandler");
var errorHandler = /* @__PURE__ */ __name((err, c) => {
  if ("getResponse" in err) {
    const res = err.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err);
  return c.text("Internal Server Error", 500);
}, "errorHandler");
var Hono = class Hono2 {
  static {
    __name(this, "Hono");
  }
  get;
  post;
  put;
  delete;
  options;
  patch;
  query;
  all;
  on;
  use;
  router;
  getPath;
  _basePath = "/";
  #path = "/";
  routes = [];
  constructor(options = {}) {
    [...METHODS, "all"].forEach((method) => {
      this[method] = (args1, ...args) => {
        const methodName = method.toUpperCase();
        if (typeof args1 === "string") this.#path = args1;
        else this.#addRoute(methodName, this.#path, args1);
        args.forEach((handler) => {
          this.#addRoute(methodName, this.#path, handler);
        });
        return this;
      };
    });
    this.on = (method, path, ...handlers) => {
      for (const p of [path].flat()) {
        this.#path = p;
        for (const m of [method].flat()) {
          const methodName = m.toUpperCase();
          for (const handler of handlers) this.#addRoute(methodName, this.#path, handler);
        }
      }
      return this;
    };
    this.use = (arg1, ...handlers) => {
      if (typeof arg1 === "string") this.#path = arg1;
      else {
        this.#path = "*";
        handlers.unshift(arg1);
      }
      handlers.forEach((handler) => {
        this.#addRoute("ALL", this.#path, handler);
      });
      return this;
    };
    const { strict, ...optionsWithoutStrict } = options;
    Object.assign(this, optionsWithoutStrict);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #clone() {
    const clone = new Hono2({
      router: this.router,
      getPath: this.getPath
    });
    clone.errorHandler = this.errorHandler;
    clone.#notFoundHandler = this.#notFoundHandler;
    clone.routes = this.routes;
    return clone;
  }
  #notFoundHandler = notFoundHandler;
  errorHandler = errorHandler;
  /**
  * `.route()` allows grouping other Hono instance in routes.
  *
  * @see {@link https://hono.dev/docs/api/routing#grouping}
  *
  * @param {string} path - base Path
  * @param {Hono} app - other Hono instance
  * @returns {Hono} routed Hono instance
  *
  * @example
  * ```ts
  * const app = new Hono()
  * const app2 = new Hono()
  *
  * app2.get("/user", (c) => c.text("user"))
  * app.route("/api", app2) // GET /api/user
  * ```
  */
  route(path, app2) {
    const subApp = this.basePath(path);
    app2.routes.map((r) => {
      let handler;
      if (app2.errorHandler === errorHandler) handler = r.handler;
      else {
        handler = /* @__PURE__ */ __name(async (c, next) => (await compose([], app2.errorHandler)(c, () => r.handler(c, next))).res, "handler");
        handler[COMPOSED_HANDLER] = r.handler;
      }
      subApp.#addRoute(r.method, r.path, handler, r.basePath);
    });
    return this;
  }
  /**
  * `.basePath()` allows base paths to be specified.
  *
  * @see {@link https://hono.dev/docs/api/routing#base-path}
  *
  * @param {string} path - base Path
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * const api = new Hono().basePath('/api')
  * ```
  */
  basePath(path) {
    const subApp = this.#clone();
    subApp._basePath = mergePath(this._basePath, path);
    return subApp;
  }
  /**
  * `.onError()` handles an error and returns a customized Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#error-handling}
  *
  * @param {ErrorHandler} handler - request Handler for error
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.onError((err, c) => {
  *   console.error(`${err}`)
  *   return c.text('Custom Error Message', 500)
  * })
  * ```
  */
  onError = /* @__PURE__ */ __name((handler) => {
    this.errorHandler = handler;
    return this;
  }, "onError");
  /**
  * `.notFound()` allows you to customize a Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#not-found}
  *
  * @param {NotFoundHandler} handler - request handler for not-found
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.notFound((c) => {
  *   return c.text('Custom 404 Message', 404)
  * })
  * ```
  */
  notFound = /* @__PURE__ */ __name((handler) => {
    this.#notFoundHandler = handler;
    return this;
  }, "notFound");
  /**
  * `.mount()` allows you to mount applications built with other frameworks into your Hono application.
  *
  * @deprecated Use `mount()` from `hono/mount` instead. `.mount()` will be removed in v5.
  *
  * @see {@link https://hono.dev/docs/api/hono#mount}
  *
  * @param {string} path - base Path
  * @param {Function} applicationHandler - other Request Handler
  * @param {MountOptions} [options] - options of `.mount()`
  * @returns {Hono} mounted Hono instance
  * @throws {Error} If automatic request rewriting encounters duplicate path parameter names or an optional regular expression parameter.
  * @throws {HTTPException} With status 400 if automatic request rewriting cannot safely preserve the routed path.
  *
  * @example
  * ```ts
  * import { Router as IttyRouter } from 'itty-router'
  * import { Hono } from 'hono'
  * // Create itty-router application
  * const ittyRouter = IttyRouter()
  * // GET /itty-router/hello
  * ittyRouter.get('/hello', () => new Response('Hello from itty-router'))
  *
  * const app = new Hono()
  * app.mount('/itty-router', ittyRouter.handle)
  * ```
  *
  * @example
  * ```ts
  * const app = new Hono()
  * // Send the request to another application without modification.
  * app.mount('/app', anotherApp, {
  *   replaceRequest: (req) => req,
  * })
  * ```
  */
  mount(path, applicationHandler, options) {
    let replaceRequest;
    let optionHandler;
    if (options) {
      if (typeof options === "function") optionHandler = options;
      else {
        optionHandler = options.optionHandler;
        if (options.replaceRequest === false) replaceRequest = /* @__PURE__ */ __name((request) => request, "replaceRequest");
        else replaceRequest = options.replaceRequest;
      }
    }
    const getOptions = optionHandler ? (c) => {
      const options2 = optionHandler(c);
      return Array.isArray(options2) ? options2 : [options2];
    } : (c) => {
      let executionContext = void 0;
      try {
        executionContext = c.executionCtx;
      } catch {
      }
      return [c.env, executionContext];
    };
    const defaultReplaceRequest = /* @__PURE__ */ __name((c) => {
      const mountedRoutePath = routePath(c);
      return createMountedRequest(c, mountedRoutePath.replace(/\/?\*$/, ""), mountedRoutePath);
    }, "defaultReplaceRequest");
    const handler = /* @__PURE__ */ __name(async (c, next) => {
      const res = await applicationHandler(replaceRequest ? replaceRequest(c.req.raw) : defaultReplaceRequest(c), ...getOptions(c));
      if (res) return res;
      await next();
    }, "handler");
    this.#addRoute("ALL", mergePath(path, "*"), handler);
    return this;
  }
  #addRoute(method, path, handler, baseRoutePath) {
    path = mergePath(this._basePath, path);
    const r = {
      basePath: baseRoutePath !== void 0 ? mergePath(this._basePath, baseRoutePath) : this._basePath,
      path,
      method,
      handler
    };
    this.router.add(method, path, [handler, r]);
    this.routes.push(r);
  }
  #handleError(err, c) {
    if (err instanceof Error) return this.errorHandler(err, c);
    throw err;
  }
  #dispatch(request, executionCtx, env, method) {
    if (method === "HEAD") return (async () => new Response(null, await this.#dispatch(request, executionCtx, env, "GET")))();
    const path = this.getPath(request, { env });
    const matchResult = this.router.match(method, path);
    const c = new Context(request, {
      path,
      matchResult,
      env,
      executionCtx,
      notFoundHandler: this.#notFoundHandler
    });
    if (matchResult[0].length === 1) {
      let res;
      try {
        res = matchResult[0][0][0][0](c, async () => {
          c.res = await this.#notFoundHandler(c);
        });
      } catch (err) {
        return this.#handleError(err, c);
      }
      return res instanceof Promise ? res.then((resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))).catch((err) => this.#handleError(err, c)) : res ?? this.#notFoundHandler(c);
    }
    const composed = compose(matchResult[0], this.errorHandler, this.#notFoundHandler);
    return (async () => {
      try {
        const context = await composed(c);
        if (!context.finalized) throw new Error("Context is not finalized. Did you forget to return a Response object or `await next()`?");
        return context.res;
      } catch (err) {
        return this.#handleError(err, c);
      }
    })();
  }
  /**
  * `.fetch()` will be entry point of your app.
  *
  * @see {@link https://hono.dev/docs/api/hono#fetch}
  *
  * @param {Request} request - request Object of request
  * @param {Env} env - env Object
  * @param {ExecutionContext} executionCtx - context of execution
  * @returns {Response | Promise<Response>} response of request
  *
  */
  fetch = /* @__PURE__ */ __name((request, ...rest) => {
    return this.#dispatch(request, rest[1], rest[0], request.method);
  }, "fetch");
  /**
  * `.request()` is a useful method for testing.
  * You can pass a URL or pathname to send a GET request.
  * app will return a Response object.
  * ```ts
  * test('GET /hello is ok', async () => {
  *   const res = await app.request('/hello')
  *   expect(res.status).toBe(200)
  * })
  * ```
  * @see https://hono.dev/docs/api/hono#request
  */
  request = /* @__PURE__ */ __name((input, requestInit, Env, executionCtx) => {
    if (input instanceof Request) return this.fetch(requestInit ? new Request(input, requestInit) : input, Env, executionCtx);
    input = input.toString();
    return this.fetch(new Request(/^https?:\/\//.test(input) ? input : `http://localhost${mergePath("/", input)}`, requestInit), Env, executionCtx);
  }, "request");
  /**
  * `.fire()` automatically adds a global fetch event listener.
  * This can be useful for environments that adhere to the Service Worker API, such as non-ES module Cloudflare Workers.
  * @deprecated
  * Use `fire` from `hono/service-worker` instead.
  * ```ts
  * import { Hono } from 'hono'
  * import { fire } from 'hono/service-worker'
  *
  * const app = new Hono()
  * // ...
  * fire(app)
  * ```
  * @see https://hono.dev/docs/api/hono#fire
  * @see https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
  * @see https://developers.cloudflare.com/workers/reference/migrate-to-module-workers/
  */
  fire = /* @__PURE__ */ __name(() => {
    addEventListener("fetch", (event) => {
      event.respondWith(this.#dispatch(event.request, event, void 0, event.request.method));
    });
  }, "fire");
};

// ../../node_modules/hono/dist/router/utils.js
var createNullObject = /* @__PURE__ */ __name(() => /* @__PURE__ */ Object.create(null), "createNullObject");

// ../../node_modules/hono/dist/router/reg-exp-router/matcher.js
var emptyParam = [];
function match(method, path) {
  const matchers = this.buildAllMatchers();
  const match2 = /* @__PURE__ */ __name(((method2, path2) => {
    const matcher = matchers[method2] || matchers["ALL"];
    const staticMatch = matcher[2][path2];
    if (staticMatch) return staticMatch;
    const match3 = path2.match(matcher[0]);
    if (!match3) return [[], emptyParam];
    const index = match3.indexOf("", 1);
    return [matcher[1][index], match3];
  }), "match");
  this.match = match2;
  return match2(method, path);
}
__name(match, "match");

// ../../node_modules/hono/dist/router/reg-exp-router/node.js
var LABEL_REG_EXP_STR = "[^/]+";
var ONLY_WILDCARD_REG_EXP_STR = "[^]*";
var TAIL_WILDCARD_REG_EXP_STR = "(?:|/[^]*)";
var PATH_ERROR = /* @__PURE__ */ Symbol();
var regExpMetaChars = /* @__PURE__ */ new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1) return b.length === 1 ? a < b ? -1 : 1 : -1;
  if (b.length === 1) return 1;
  if (a === "[^]*" || a === "(?:|/[^]*)") return b === "[^]*" ? -1 : 1;
  else if (b === "[^]*" || b === "(?:|/[^]*)") return -1;
  if (a === "[^/]+") return 1;
  else if (b === "[^/]+") return -1;
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
__name(compareKey, "compareKey");
var Node = class Node2 {
  static {
    __name(this, "Node");
  }
  #index;
  #varIndex;
  #children = createNullObject();
  insert(tokens, index, paramMap, context, keys) {
    let node = this;
    for (let i = 0, len = tokens.length; i < len; i++) {
      const token = tokens[i];
      const pattern = token.length === 1 ? token === "*" ? i === len - 1 ? [
        "",
        "",
        ONLY_WILDCARD_REG_EXP_STR
      ] : [
        "",
        "",
        LABEL_REG_EXP_STR
      ] : null : token === "/*" ? [
        "",
        "",
        TAIL_WILDCARD_REG_EXP_STR
      ] : token.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
      let nextNode;
      if (pattern) {
        const name = pattern[1];
        let regexpStr = pattern[2] || "[^/]+";
        if (name && pattern[2]) {
          if (new RegExp(regexpStr).test("")) throw PATH_ERROR;
          regexpStr = regexpStr.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:");
          if (/\((?!\?:)/.test(regexpStr)) throw PATH_ERROR;
          if (regexpStr.length === 1 && regExpMetaChars.has(regexpStr)) throw PATH_ERROR;
        }
        keys.push(regexpStr);
        nextNode = node.#children[regexpStr];
        if (!nextNode) {
          if (regexpStr !== "[^]*" && regexpStr !== "(?:|/[^]*)") {
            for (const k in node.#children) if ((regexpStr.length > 1 || k.length > 1) && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          }
          nextNode = node.#children[regexpStr] = new Node2();
        }
        if (name !== "") {
          nextNode.#varIndex ??= context.varIndex++;
          paramMap.push([name, nextNode.#varIndex]);
        }
      } else {
        keys.push(token);
        nextNode = node.#children[token];
        if (!nextNode) {
          for (const k in node.#children) if (k.length > 1 && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          nextNode = node.#children[token] = new Node2();
        }
      }
      node = nextNode;
    }
    if (node.#index !== void 0) throw PATH_ERROR;
    node.#index = index;
  }
  buildRegExpStr() {
    const strList = Object.keys(this.#children).sort(compareKey).map((k) => {
      const c = this.#children[k];
      const childStr = c.buildRegExpStr();
      return childStr === "" ? "" : (typeof c.#varIndex === "number" ? `(${k})@${c.#varIndex}` : regExpMetaChars.has(k) ? `\\${k}` : k) + childStr;
    }).filter(Boolean);
    if (typeof this.#index === "number" && this.#index !== -1) strList.unshift(`#${this.#index}`);
    if (strList.length === 0) return "";
    if (strList.length === 1) return strList[0];
    return "(?:" + strList.join("|") + ")";
  }
};

// ../../node_modules/hono/dist/router/reg-exp-router/trie.js
var Trie = class {
  static {
    __name(this, "Trie");
  }
  #context = { varIndex: 0 };
  #root = new Node();
  #index = 0;
  paths = createNullObject();
  insert(path, isStatic) {
    const keys = [];
    if (isStatic) {
      this.#root.insert(path.split(""), -1, [], this.#context, keys);
      this.paths[path] = [
        -1,
        [],
        keys
      ];
      return;
    }
    const paramAssoc = [];
    const groups = [];
    let markedPath = path;
    for (let i = 0; ; ) {
      let replaced = false;
      markedPath = markedPath.replace(/\{(?:\{[\d,]+\}|[^}])+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced) break;
    }
    const tokens = markedPath.match(/(?::[^\/]+)|(?:\/\*$)|./gs) || [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1; j >= 0; j--) if (tokens[j].indexOf(mark) !== -1) {
        tokens[j] = tokens[j].replace(mark, groups[i][1]);
        break;
      }
    }
    this.#root.insert(tokens, this.#index, paramAssoc, this.#context, keys);
    this.paths[path] = [
      this.#index++,
      paramAssoc,
      keys
    ];
  }
  buildRegExp() {
    let regexp = this.#root.buildRegExpStr();
    if (regexp === "") return [
      /^$/,
      [],
      []
    ];
    let captureIndex = 0;
    const indexReplacementMap = [];
    const paramReplacementMap = [];
    regexp = regexp.replace(/#(\d+)|@(\d+)|\.\*\$/g, (_, handlerIndex, paramIndex) => {
      if (handlerIndex !== void 0) {
        indexReplacementMap[++captureIndex] = Number(handlerIndex);
        return "$()";
      }
      if (paramIndex !== void 0) {
        paramReplacementMap[Number(paramIndex)] = ++captureIndex;
        return "";
      }
      return "";
    });
    return [
      new RegExp(`^${regexp}`),
      indexReplacementMap,
      paramReplacementMap
    ];
  }
};

// ../../node_modules/hono/dist/router/reg-exp-router/router.js
function endsWithWildcard(keys) {
  const tail = keys[keys.length - 1];
  return tail === "[^]*" || tail === "(?:|/[^]*)";
}
__name(endsWithWildcard, "endsWithWildcard");
function covers(wildcard, target) {
  const last = wildcard.length - 1;
  for (let i = 0; i < last; i++) if (wildcard[i] !== target[i]) return false;
  return wildcard[last] === "[^]*" || target.length === last || target[last] === "/";
}
__name(covers, "covers");
var RegExpRouter = class {
  static {
    __name(this, "RegExpRouter");
  }
  name = "RegExpRouter";
  #handlers;
  #tries;
  constructor() {
    this.#handlers = { ["ALL"]: [] };
    this.#tries = { ["ALL"]: new Trie() };
  }
  #insertPath(method, path) {
    try {
      this.#tries[method].insert(path, !/\*|\/:/.test(path));
    } catch (e) {
      throw e === PATH_ERROR ? new UnsupportedPathError(path) : e;
    }
  }
  add(method, path, handler) {
    const handlers = this.#handlers;
    if (!handlers) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    const tries = this.#tries;
    if (!handlers[method]) {
      tries[method] = new Trie();
      handlers[method] = [...handlers["ALL"]];
      for (const p in tries["ALL"].paths) this.#insertPath(method, p);
    }
    if (path === "/*") path = "*";
    const methods = method === "ALL" ? Object.keys(handlers) : [method];
    const paths = checkOptionalParameter(path) || [path];
    for (const path2 of paths) for (const m of methods) {
      if (!tries[m].paths[path2]) this.#insertPath(m, path2);
      handlers[m].push([handler, path2]);
    }
  }
  match = match;
  buildAllMatchers() {
    const matchers = createNullObject();
    for (const method of Object.keys(this.#handlers)) matchers[method] = this.#buildMatcher(method);
    this.#handlers = this.#tries = void 0;
    return matchers;
  }
  #buildMatcher(method) {
    const handlers = this.#handlers[method];
    const trie = this.#tries[method];
    const staticMap = createNullObject();
    const handlerData = [];
    const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
    const own = createNullObject();
    const entries = handlers.map(([h, p], i) => {
      (own[p] ??= []).push(i);
      return [h, trie.paths[p][1].reduceRight((map, [key, varIndex]) => {
        map[key] = paramReplacementMap[varIndex];
        return map;
      }, createNullObject())];
    });
    const wildcards = Object.keys(own).filter((p) => endsWithWildcard(trie.paths[p][2]));
    for (const path in trie.paths) {
      const [index, , keys] = trie.paths[path];
      const indexes = [...own[path]];
      for (const p of wildcards) if (p !== path && covers(trie.paths[p][2], keys)) indexes.push(...own[p]);
      const data = indexes.sort((a, b) => a - b).map((i) => entries[i]);
      if (index === -1) {
        const last = Math.max(-1, ...data.flatMap(([, map]) => Object.values(map)));
        staticMap[path] = [data, last === -1 ? emptyParam : path.match(regexp).slice(0, last + 1)];
      } else handlerData[index] = data;
    }
    return [
      regexp,
      indexReplacementMap.map((i) => handlerData[i]),
      staticMap
    ];
  }
};

// ../../node_modules/hono/dist/router/smart-router/router.js
var SmartRouter = class {
  static {
    __name(this, "SmartRouter");
  }
  name = "SmartRouter";
  #routers = [];
  #routes = [];
  constructor(init) {
    this.#routers = init.routers;
  }
  add(method, path, handler) {
    if (!this.#routes) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    this.#routes.push([
      method,
      path,
      handler
    ]);
  }
  match(method, path) {
    if (!this.#routes) throw new Error("Fatal error");
    const routers = this.#routers;
    const routes = this.#routes;
    const len = routers.length;
    let i = 0;
    let res;
    for (; i < len; i++) {
      const router = routers[i];
      try {
        for (let i2 = 0, len2 = routes.length; i2 < len2; i2++) router.add(...routes[i2]);
        res = router.match(method, path);
      } catch (e) {
        if (e instanceof UnsupportedPathError) continue;
        throw e;
      }
      this.match = router.match.bind(router);
      this.#routers = [router];
      this.#routes = void 0;
      break;
    }
    if (i === len) throw new Error("Fatal error");
    this.name = `SmartRouter + ${this.activeRouter.name}`;
    return res;
  }
  get activeRouter() {
    if (this.#routes || this.#routers.length !== 1) throw new Error("No active router has been determined yet.");
    return this.#routers[0];
  }
};

// ../../node_modules/hono/dist/router/trie-router/node.js
var emptyParams = createNullObject();
var order = 0;
var Node3 = class Node4 {
  static {
    __name(this, "Node");
  }
  #methods = [];
  #children = createNullObject();
  #patterns = [];
  #pattern;
  #params = emptyParams;
  insert(method, path, handler) {
    let curNode = this;
    const parts = splitRoutingPath(path);
    const possibleKeys = /* @__PURE__ */ new Set();
    let i = 0;
    for (const p of parts) {
      const nextP = parts[++i];
      const pattern = getPattern(p, nextP) || (nextP === void 0 && p && p.indexOf("*") === p.length - 1 ? p : null);
      const isParam = Array.isArray(pattern);
      const key = isParam ? pattern[0] : pattern || p;
      const child = curNode.#children[key] ||= new Node4();
      if (pattern && !child.#pattern) {
        child.#pattern = pattern;
        curNode.#patterns.push(child);
      }
      curNode = child;
      if (isParam) possibleKeys.add(pattern[1]);
    }
    curNode.#methods.push({ [method]: {
      handler,
      possibleKeys: [...possibleKeys],
      score: ++order
    } });
  }
  #pushHandlerSets(handlerSets, node, method, nodeParams, params) {
    for (let i = 0, len = node.#methods.length; i < len; i++) {
      const m = node.#methods[i];
      const handlerSet = m[method] || m["ALL"];
      if (handlerSet) {
        handlerSet.params = createNullObject();
        handlerSets.push(handlerSet);
        for (let i2 = 0, len2 = handlerSet.possibleKeys.length; i2 < len2; i2++) {
          const key = handlerSet.possibleKeys[i2];
          handlerSet.params[key] = params?.[key] && !i2 ? params[key] : nodeParams[key] ?? params?.[key];
        }
      }
    }
  }
  search(method, path) {
    const handlerSets = [];
    this.#params = emptyParams;
    let curNodes = [this];
    const parts = splitPath(path);
    const curNodesQueue = [];
    const len = parts.length;
    let partOffsets = null;
    for (let i = 0; i < len; i++) {
      const part = parts[i];
      const isLast = i === len - 1;
      const tempNodes = [];
      for (let j = 0, len2 = curNodes.length; j < len2; j++) {
        const node = curNodes[j];
        const nextNode = node.#children[part];
        if (nextNode) {
          nextNode.#params = node.#params;
          if (isLast) {
            if (nextNode.#children["*"]) this.#pushHandlerSets(handlerSets, nextNode.#children["*"], method, node.#params);
            this.#pushHandlerSets(handlerSets, nextNode, method, node.#params);
          } else tempNodes.push(nextNode);
        }
        for (const child of node.#patterns) {
          const pattern = child.#pattern;
          const params = node.#params === emptyParams ? {} : { ...node.#params };
          if (typeof pattern === "string") {
            if (pattern === "*" || part.startsWith(pattern.slice(0, -1))) {
              this.#pushHandlerSets(handlerSets, child, method, node.#params);
              if (pattern === "*") {
                child.#params = params;
                tempNodes.push(child);
              }
            }
            continue;
          }
          const [, name, matcher] = pattern;
          if (!part && matcher === true) continue;
          if (matcher !== true) {
            if (!partOffsets) {
              partOffsets = [];
              let offset = path[0] === "/" ? 1 : 0;
              for (let p = 0; p < len; p++) {
                partOffsets[p] = offset;
                offset += parts[p].length + 1;
              }
            }
            const restPathString = path.slice(partOffsets[i]);
            const m = matcher.exec(restPathString);
            if (m) {
              if (!Object.hasOwn(params, name)) params[name] = m[0];
              this.#pushHandlerSets(handlerSets, child, method, node.#params, params);
              if (m[0].length === restPathString.length && child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, node.#params, params);
              for (const _ in child.#children) {
                child.#params = params;
                const componentCount = m[0].match(/\//g)?.length ?? 0;
                (curNodesQueue[componentCount] ||= []).push(child);
                break;
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(part)) {
            if (!Object.hasOwn(params, name)) params[name] = part;
            if (isLast) {
              this.#pushHandlerSets(handlerSets, child, method, params, node.#params);
              if (child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, params, node.#params);
            } else {
              child.#params = params;
              tempNodes.push(child);
            }
          }
        }
      }
      const shifted = curNodesQueue.shift();
      curNodes = shifted ? tempNodes.concat(shifted) : tempNodes;
    }
    if (handlerSets[1]) handlerSets.sort((a, b) => {
      return a.score - b.score;
    });
    return [handlerSets.map(({ handler, params }) => [handler, params])];
  }
};

// ../../node_modules/hono/dist/router/trie-router/router.js
var TrieRouter = class {
  static {
    __name(this, "TrieRouter");
  }
  name = "TrieRouter";
  #node = new Node3();
  add(method, path, handler) {
    for (const result of checkOptionalParameter(path) || [path]) this.#node.insert(method, result, handler);
  }
  match(method, path) {
    return this.#node.search(method, path);
  }
};

// ../../node_modules/hono/dist/hono.js
var Hono3 = class extends Hono {
  static {
    __name(this, "Hono");
  }
  /**
  * Creates an instance of the Hono class.
  *
  * @param options - Optional configuration options for the Hono instance.
  */
  constructor(options = {}) {
    super(options);
    this.router = options.router ?? new SmartRouter({ routers: [new RegExpRouter(), new TrieRouter()] });
  }
};

// ../../node_modules/hono/dist/utils/cookie.js
var relaxedCookieNameRegEx = /^[!#-:<>-[\]-~]+$/;
var validCookieValueRegEx = /^[ !#-:<-[\]-~]*$/;
var trimCookieWhitespace = /* @__PURE__ */ __name((value) => {
  let start = 0;
  let end = value.length;
  while (start < end) {
    const charCode = value.charCodeAt(start);
    if (charCode !== 32 && charCode !== 9) break;
    start++;
  }
  while (end > start) {
    const charCode = value.charCodeAt(end - 1);
    if (charCode !== 32 && charCode !== 9) break;
    end--;
  }
  return start === 0 && end === value.length ? value : value.slice(start, end);
}, "trimCookieWhitespace");
var parse = /* @__PURE__ */ __name((cookie, name) => {
  if (name && cookie.indexOf(name) === -1) return {};
  const pairs = cookie.split(";");
  const parsedCookie = /* @__PURE__ */ Object.create(null);
  for (const pairStr of pairs) {
    const valueStartPos = pairStr.indexOf("=");
    if (valueStartPos === -1) continue;
    const cookieName = trimCookieWhitespace(pairStr.substring(0, valueStartPos));
    if (name && name !== cookieName || !relaxedCookieNameRegEx.test(cookieName) || cookieName in parsedCookie) continue;
    let cookieValue = trimCookieWhitespace(pairStr.substring(valueStartPos + 1));
    if (cookieValue.length >= 2 && cookieValue.startsWith('"') && cookieValue.endsWith('"')) cookieValue = cookieValue.slice(1, -1);
    if (validCookieValueRegEx.test(cookieValue)) {
      parsedCookie[cookieName] = tryDecodeURIComponent(cookieValue);
      if (name) break;
    }
  }
  return parsedCookie;
}, "parse");

// ../../node_modules/hono/dist/helper/cookie/index.js
var getCookie = /* @__PURE__ */ __name((c, key, prefix) => {
  const cookie = c.req.raw.headers.get("Cookie");
  if (typeof key === "string") {
    if (!cookie) return;
    let finalKey = key;
    if (prefix === "secure") finalKey = "__Secure-" + key;
    else if (prefix === "host") finalKey = "__Host-" + key;
    return parse(cookie, finalKey)[finalKey];
  }
  if (!cookie) return {};
  return parse(cookie);
}, "getCookie");

// ../../packages/infra-crypto/src/index.ts
var encoder = new TextEncoder();
function randomToken(bytes = 32) {
  if (!Number.isInteger(bytes) || bytes < 16 || bytes > 64) throw new Error("token size must be 16..64 bytes");
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return base64url(buf);
}
__name(randomToken, "randomToken");
async function sha256Hex(input) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return hex(new Uint8Array(digest));
}
__name(sha256Hex, "sha256Hex");
function timingSafeEqualStr(a, b) {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
__name(timingSafeEqualStr, "timingSafeEqualStr");
var OWNER_PASSWORD_DOMAIN = "lga-owner-password-v1:";
function ownerPasswordVerifier(password) {
  return sha256Hex(OWNER_PASSWORD_DOMAIN + password);
}
__name(ownerPasswordVerifier, "ownerPasswordVerifier");
var TOKEN_DOMAIN = "lga-token-v1:";
function tokenHash(token) {
  return sha256Hex(TOKEN_DOMAIN + token);
}
__name(tokenHash, "tokenHash");
function hex(bytes) {
  let s = "";
  for (const b of bytes) s += b.toString(16).padStart(2, "0");
  return s;
}
__name(hex, "hex");
function base64url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(base64url, "base64url");

// src/auth.ts
var SESSION_COOKIE = "lga_session";
var SESSION_TTL_SECONDS = 30 * 24 * 3600;
var LOGIN_WINDOW_MINUTES = 15;
var LOGIN_MAX_FAILURES = 5;
var LAST_SEEN_UPDATE_MS = 36e5;
function nowIso(nowMs = Date.now()) {
  return new Date(nowMs).toISOString();
}
__name(nowIso, "nowIso");
function windowStart(nowMs) {
  const size = LOGIN_WINDOW_MINUTES * 6e4;
  const start = Math.floor(nowMs / size) * size;
  return { key: nowIso(start), endsMs: start + size };
}
__name(windowStart, "windowStart");
async function login(env, password, userAgent, nowMs = Date.now()) {
  const expected = env.OWNER_PASSWORD_SHA256?.trim().toLowerCase();
  if (!expected || !/^[0-9a-f]{64}$/.test(expected)) return { kind: "not_configured" };
  const w = windowStart(nowMs);
  const row = await env.DB.prepare("SELECT failures FROM auth_failures WHERE window_start = ?1").bind(w.key).first();
  if ((row?.failures ?? 0) >= LOGIN_MAX_FAILURES) {
    return { kind: "throttled", retryAfterSeconds: Math.max(1, Math.ceil((w.endsMs - nowMs) / 1e3)) };
  }
  const actual = await ownerPasswordVerifier(password);
  if (!timingSafeEqualStr(actual, expected)) {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO auth_failures (window_start, failures) VALUES (?1, 1) ON CONFLICT(window_start) DO UPDATE SET failures = failures + 1"
      ).bind(w.key),
      env.DB.prepare("DELETE FROM auth_failures WHERE window_start < ?1").bind(nowIso(nowMs - 24 * 36e5))
    ]);
    return { kind: "invalid" };
  }
  const token = randomToken();
  const hash = await tokenHash(token);
  const created = nowIso(nowMs);
  const expiresAt = nowIso(nowMs + SESSION_TTL_SECONDS * 1e3);
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at, user_agent) VALUES (?1, 1, ?2, ?3, ?2, ?4)"
    ).bind(hash, created, expiresAt, userAgent ? userAgent.slice(0, 200) : null),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?1").bind(created)
  ]);
  return { kind: "ok", token, expiresAt };
}
__name(login, "login");
async function readSession(env, token, nowMs = Date.now()) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const hash = await tokenHash(token);
  const row = await env.DB.prepare(
    "SELECT user_id, expires_at, last_seen_at FROM sessions WHERE token_hash = ?1 AND expires_at > ?2"
  ).bind(hash, nowIso(nowMs)).first();
  if (!row) return null;
  if (row.last_seen_at < nowIso(nowMs - LAST_SEEN_UPDATE_MS)) {
    await env.DB.prepare("UPDATE sessions SET last_seen_at = ?2 WHERE token_hash = ?1").bind(hash, nowIso(nowMs)).run();
  }
  return { userId: row.user_id, expiresAt: row.expires_at, tokenHash: hash };
}
__name(readSession, "readSession");
async function logout(env, token) {
  if (!token) return;
  await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?1").bind(await tokenHash(token)).run();
}
__name(logout, "logout");
function sessionCookie(token, maxAgeSeconds) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAgeSeconds}`;
}
__name(sessionCookie, "sessionCookie");
function clearedSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}
__name(clearedSessionCookie, "clearedSessionCookie");

// src/app-env.ts
var MAX_BODY_CHARS = 1e6;
async function readJsonBody(c) {
  const declared = Number(c.req.header("Content-Length") ?? "0");
  if (declared > MAX_BODY_CHARS * 4) return { ok: false, res: c.json({ error: "payload_too_large" }, 413) };
  const text = await c.req.text();
  if (text.length > MAX_BODY_CHARS) return { ok: false, res: c.json({ error: "payload_too_large" }, 413) };
  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, res: c.json({ error: "invalid_json" }, 400) };
  }
}
__name(readJsonBody, "readJsonBody");
function isRecord(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
__name(isRecord, "isRecord");
var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
var MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
function isIsoDate(v) {
  return typeof v === "string" && DATE_RE.test(v);
}
__name(isIsoDate, "isIsoDate");
function isMonth(v) {
  return typeof v === "string" && MONTH_RE.test(v);
}
__name(isMonth, "isMonth");
var dateFormatters = /* @__PURE__ */ new Map();
function localDateOf(nowMs, timeZone) {
  let f = dateFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    dateFormatters.set(timeZone, f);
  }
  return f.format(new Date(nowMs));
}
__name(localDateOf, "localDateOf");
function shiftMonth(month, delta) {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + delta;
  const yy = y + Math.floor(m / 12);
  const mm = (m % 12 + 12) % 12;
  return `${String(yy).padStart(4, "0")}-${String(mm + 1).padStart(2, "0")}`;
}
__name(shiftMonth, "shiftMonth");

// src/budget.ts
var daysIn = /* @__PURE__ */ __name((month) => {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}, "daysIn");
function mulDivHalfUp(a, b, c) {
  const n = a * b * 2 + c;
  if (!Number.isSafeInteger(n)) throw new Error("overflow");
  return (n - n % (2 * c)) / (2 * c);
}
__name(mulDivHalfUp, "mulDivHalfUp");
async function budgetView(c, userId, monthArg) {
  const db = c.env.DB;
  const tzRow = await db.prepare("SELECT timezone FROM users WHERE id = ?1").bind(userId).first();
  const today = localDateOf(Date.now(), tzRow?.timezone ?? "Europe/Moscow");
  const current = today.slice(0, 7);
  const month = monthArg ?? current;
  const [b, spent, basket] = await db.batch([
    db.prepare(
      `SELECT amount_kop, month FROM monthly_budgets WHERE user_id = ?1 AND month IN (?2, 'default')
         ORDER BY CASE month WHEN 'default' THEN 1 ELSE 0 END LIMIT 1`
    ).bind(userId, month),
    db.prepare("SELECT COALESCE(SUM(pay_sum_kop), 0) AS s FROM receipts WHERE user_id = ?1 AND accounting_month = ?2").bind(userId, month),
    db.prepare(
      `SELECT b.quantity_milli AS q, o.unit_price_kop AS p FROM basket_items b JOIN users u ON u.id = b.user_id
         LEFT JOIN price_observations o ON o.id = (SELECT id FROM price_observations WHERE product_id = b.product_id
           AND store_id = COALESCE(u.lenta_store_id, 10) ORDER BY observed_at DESC, id DESC LIMIT 1)
         WHERE b.user_id = ?1`
    ).bind(userId)
  ]);
  const budgetRow = b?.results[0];
  const spentKop = (spent?.results[0]).s;
  const basketEstimateKop = (basket?.results ?? []).reduce(
    (acc, r) => r.p === null ? acc : acc + mulDivHalfUp(r.p, r.q, 1e3),
    0
  );
  const days = daysIn(month);
  const isCurrentMonth = month === current;
  const elapsed = month < current ? days : month > current ? 0 : Number(today.slice(8, 10));
  const forecastKop = elapsed === 0 ? spentKop : isCurrentMonth ? mulDivHalfUp(spentKop, days, elapsed) : spentKop;
  const budgetKop = budgetRow?.amount_kop ?? null;
  const remainingKop = budgetKop === null ? null : budgetKop - spentKop;
  const daysLeft = days - elapsed + (isCurrentMonth ? 1 : 0);
  return {
    month,
    isCurrentMonth,
    budgetKop,
    budgetSource: budgetRow ? budgetRow.month === "default" ? "default" : "month" : null,
    spentKop,
    remainingKop,
    daysInMonth: days,
    daysElapsed: elapsed,
    forecastKop,
    forecastOverKop: budgetKop === null ? null : Math.max(0, forecastKop - budgetKop),
    dailyAllowanceKop: remainingKop === null || !isCurrentMonth || daysLeft <= 0 ? null : remainingKop <= 0 ? 0 : Math.trunc(remainingKop / daysLeft),
    basketEstimateKop
  };
}
__name(budgetView, "budgetView");
function registerBudgetRoutes(app2, requireSession2) {
  app2.get("/api/v1/budget", requireSession2, async (c) => {
    const q = c.req.query("month");
    if (q !== void 0 && !isMonth(q)) return c.json({ error: "invalid_month" }, 400);
    return c.json(await budgetView(c, c.get("session").userId, q));
  });
  app2.put("/api/v1/budget", requireSession2, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    if (!isRecord(b)) return c.json({ error: "invalid_request" }, 400);
    const scope = b["scope"];
    const amount = b["amountKop"];
    if (scope !== "default" && !isMonth(scope)) return c.json({ error: "invalid_scope" }, 400);
    if (amount !== null && (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 0 || amount > 1e11)) {
      return c.json({ error: "invalid_amount" }, 400);
    }
    const userId = c.get("session").userId;
    if (amount === null) {
      await c.env.DB.prepare("DELETE FROM monthly_budgets WHERE user_id = ?1 AND month = ?2").bind(userId, scope).run();
    } else {
      await c.env.DB.prepare(
        `INSERT INTO monthly_budgets (user_id, month, amount_kop, updated_at) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(user_id, month) DO UPDATE SET amount_kop = excluded.amount_kop, updated_at = excluded.updated_at`
      ).bind(userId, scope, amount, nowIso()).run();
    }
    return c.json(await budgetView(c, userId, scope === "default" ? void 0 : scope));
  });
  const readPrefs = /* @__PURE__ */ __name(async (c) => {
    const row = await c.env.DB.prepare("SELECT food_notes, servings, presentation_mode FROM user_preferences WHERE user_id = ?1").bind(c.get("session").userId).first();
    return { foodNotes: row?.food_notes ?? "", servings: row?.servings ?? 2, presentationMode: row?.presentation_mode === 1 };
  }, "readPrefs");
  app2.get("/api/v1/preferences", requireSession2, async (c) => c.json(await readPrefs(c)));
  app2.put("/api/v1/preferences", requireSession2, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    if (!isRecord(b)) return c.json({ error: "invalid_request" }, 400);
    const cur = await readPrefs(c);
    const notes = "foodNotes" in b ? b["foodNotes"] : cur.foodNotes;
    const servings = "servings" in b ? b["servings"] : cur.servings;
    const pres = "presentationMode" in b ? b["presentationMode"] : cur.presentationMode;
    if (typeof notes !== "string" || notes.length > 500 || typeof servings !== "number" || !Number.isInteger(servings) || servings < 1 || servings > 12 || typeof pres !== "boolean") {
      return c.json({ error: "invalid_request" }, 400);
    }
    await c.env.DB.prepare(
      `INSERT INTO user_preferences (user_id, food_notes, servings, presentation_mode, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT(user_id) DO UPDATE SET food_notes = excluded.food_notes, servings = excluded.servings,
         presentation_mode = excluded.presentation_mode, updated_at = excluded.updated_at`
    ).bind(c.get("session").userId, notes.trim(), servings, pres ? 1 : 0, nowIso()).run();
    return c.json({ foodNotes: notes.trim(), servings, presentationMode: pres });
  });
}
__name(registerBudgetRoutes, "registerBudgetRoutes");

// ../../packages/money/src/quantity.ts
var QuantityError = class extends Error {
  static {
    __name(this, "QuantityError");
  }
  name = "QuantityError";
};
var QUANTITY_BOUND_MILLI = 1e9;
var DECIMAL_QTY = /^(\d{1,7})(?:\.(\d{1,3}))?$/;
function parseQuantityMilliString(input) {
  const m = DECIMAL_QTY.exec(input);
  if (!m) {
    throw new QuantityError(`Not a quantity with \u2264 3 decimals: ${JSON.stringify(input)}`);
  }
  const whole = Number(m[1]);
  const frac = Number((m[2] ?? "").padEnd(3, "0"));
  const value = whole * 1e3 + frac;
  if (!Number.isSafeInteger(value) || value > QUANTITY_BOUND_MILLI) {
    throw new QuantityError("Quantity out of range");
  }
  return value;
}
__name(parseQuantityMilliString, "parseQuantityMilliString");
function quantityMilliFromJson(value) {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new QuantityError("Non-finite quantity");
    return parseQuantityMilliString(String(value));
  }
  if (typeof value === "string") {
    return parseQuantityMilliString(value.trim());
  }
  throw new QuantityError(`Unexpected quantity type: ${typeof value}`);
}
__name(quantityMilliFromJson, "quantityMilliFromJson");

// ../../packages/money/src/index.ts
var MONEY_DOMAIN_BOUND = 1e11;
var MoneyError = class extends Error {
  static {
    __name(this, "MoneyError");
  }
  name = "MoneyError";
};
function isKopecks(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= -MONEY_DOMAIN_BOUND && value <= MONEY_DOMAIN_BOUND;
}
__name(isKopecks, "isKopecks");
function kopecks(value) {
  if (!isKopecks(value)) {
    throw new MoneyError(`Invalid kopeck amount: ${String(value)}`);
  }
  return value === 0 ? 0 : value;
}
__name(kopecks, "kopecks");
var ZERO = kopecks(0);
function mulMilliHalfUp(pricePer1000, quantityMilli) {
  const p = checkInput(pricePer1000);
  if (!Number.isSafeInteger(quantityMilli) || quantityMilli < 0 || p < 0) {
    throw new MoneyError("mulMilliHalfUp expects a non-negative price and integer quantity");
  }
  const product = p * quantityMilli;
  if (!Number.isSafeInteger(product + 500)) throw new MoneyError("Multiplication overflow");
  const rounded = (product + 500 - (product + 500) % 1e3) / 1e3;
  return kopecks(rounded);
}
__name(mulMilliHalfUp, "mulMilliHalfUp");
function sum(values) {
  let total = 0;
  for (const v of values) {
    total = kopecks(total + checkInput(v));
  }
  return kopecks(total);
}
__name(sum, "sum");
var RUB_DECIMAL = /^(-?)(\d{1,10})(?:\.(\d{1,2}))?$/;
function parseRubDecimalString(input) {
  const m = RUB_DECIMAL.exec(input);
  if (!m) {
    throw new MoneyError(`Not a ruble amount with \u2264 2 decimals: ${JSON.stringify(input)}`);
  }
  const sign = m[1] === "-" ? -1 : 1;
  const rubles = Number(m[2]);
  const fraction = Number((m[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(rubles)) {
    throw new MoneyError("Ruble part out of range");
  }
  return kopecks(sign * (rubles * 100 + fraction));
}
__name(parseRubDecimalString, "parseRubDecimalString");
function fromRubJsonNumber(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new MoneyError(`Expected a finite JSON number, got ${typeof value}`);
  }
  return parseRubDecimalString(String(value));
}
__name(fromRubJsonNumber, "fromRubJsonNumber");
function checkInput(v) {
  if (!isKopecks(v)) {
    throw new MoneyError(`Invalid kopeck operand: ${String(v)}`);
  }
  return v;
}
__name(checkInput, "checkInput");

// src/lenta-catalog.ts
var CATALOG_BASE = "https://integration.api.lenta.com";
var CATALOG_CHANNEL = "lo";
var TIMEOUT_MS = 8e3;
var CatalogError = class extends Error {
  constructor(status) {
    super(`Lenta catalog HTTP ${status}`);
    this.status = status;
  }
  status;
  static {
    __name(this, "CatalogError");
  }
  name = "CatalogError";
};
var isObj = /* @__PURE__ */ __name((v) => typeof v === "object" && v !== null && !Array.isArray(v), "isObj");
var kop = /* @__PURE__ */ __name((v) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 1e11 ? v : null, "kop");
var httpsUrl = /* @__PURE__ */ __name((v) => typeof v === "string" && /^https:\/\/cdn\.api\.lenta\.com\//.test(v) && v.length <= 500 ? v : null, "httpsUrl");
function mapProduct(raw2) {
  if (!isObj(raw2)) return null;
  const id = raw2["id"];
  const name = raw2["name"];
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0 || typeof name !== "string" || name.trim() === "") return null;
  const prices = isObj(raw2["prices"]) ? raw2["prices"] : null;
  if (!prices) return null;
  const features = isObj(raw2["features"]) ? raw2["features"] : {};
  const isWeight = raw2["isWeight"] === true || features["isWeight"] === true;
  const price = kop(prices["price"]);
  const priceRegular = kop(prices["priceRegular"]);
  const cost = kop(prices["cost"]);
  const costRegular = kop(prices["costRegular"]);
  const unit = isWeight ? cost : price;
  const unitRegular = isWeight ? costRegular : priceRegular;
  if (unit === null || unitRegular === null || price === null) return null;
  const images = Array.isArray(raw2["images"]) ? raw2["images"].filter(isObj) : [];
  images.sort((a, b) => Number(a["position"] ?? 0) - Number(b["position"] ?? 0));
  const first = images[0];
  const weight = isObj(raw2["weight"]) ? raw2["weight"] : {};
  const gross = typeof weight["gross"] === "number" && Number.isSafeInteger(weight["gross"]) && weight["gross"] > 0 ? weight["gross"] : null;
  const pkg = typeof weight["package"] === "string" && weight["package"].trim() ? weight["package"].trim().slice(0, 40) : null;
  const pct = prices["discountPercentage"];
  const count = raw2["count"];
  return {
    id: String(id),
    name: name.trim().slice(0, 300),
    imageUrl: first ? httpsUrl(first["pathPreview"]) ?? httpsUrl(first["pathMedium"]) : null,
    imageLargeUrl: first ? httpsUrl(first["pathMedium"]) ?? httpsUrl(first["pathLarge"]) : null,
    isWeight,
    packageLabel: pkg,
    grossGrams: gross,
    unitPriceKop: unit,
    unitRegularPriceKop: Math.max(unitRegular, unit),
    packPriceKop: price,
    discountPercent: typeof pct === "number" && Number.isInteger(pct) && pct > 0 && pct < 100 ? pct : null,
    isPromo: prices["isPromoactionPrice"] === true,
    isLoyaltyPrice: prices["isLoyaltyCardPrice"] === true,
    inStock: typeof count === "number" ? count > 0 : true,
    categoryId: typeof raw2["categoryId"] === "number" ? raw2["categoryId"] : null
  };
}
__name(mapProduct, "mapProduct");
function mapCategory(raw2) {
  if (!isObj(raw2)) return null;
  const id = raw2["id"];
  const name = raw2["name"];
  if (typeof id !== "number" || !Number.isSafeInteger(id) || typeof name !== "string" || !name.trim()) return null;
  if (raw2["isAdult"] === true) return null;
  return {
    id,
    name: name.trim(),
    imageUrl: httpsUrl(raw2["imageWebUrl"]) ?? httpsUrl(raw2["iconUrl"]),
    hasChildren: raw2["hasChildren"] === true
  };
}
__name(mapCategory, "mapCategory");
async function getJson(path, params, storeId) {
  const url = new URL(CATALOG_BASE + path);
  url.searchParams.set("stores", String(storeId));
  url.searchParams.set("channel", CATALOG_CHANNEL);
  url.searchParams.set("retailBrand", "lo");
  for (const [k, v] of Object.entries(params)) if (v !== void 0 && v !== "") url.searchParams.set(k, String(v));
  const res = await fetch(url.toString(), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status === 404) throw new CatalogError(404);
  if (!res.ok) throw new CatalogError(res.status);
  const body = await res.json();
  if (!isObj(body)) throw new CatalogError(502);
  return body;
}
__name(getJson, "getJson");
async function fetchCategories(storeId, parentId) {
  const body = await getJson("/catalog/v1/categories", parentId ? { parentId } : { levels: 1 }, storeId);
  const list = Array.isArray(body["categories"]) ? body["categories"] : [];
  return list.map(mapCategory).filter((c) => c !== null);
}
__name(fetchCategories, "fetchCategories");
async function fetchItems(storeId, q) {
  const body = await getJson(
    "/catalog/v1/items",
    { query: q.query, categoryId: q.categoryId, offset: q.offset, limit: q.limit },
    storeId
  );
  const list = Array.isArray(body["items"]) ? body["items"] : [];
  const total = typeof body["total"] === "number" && Number.isSafeInteger(body["total"]) ? body["total"] : list.length;
  return { total, items: list.map(mapProduct).filter((p) => p !== null) };
}
__name(fetchItems, "fetchItems");
async function fetchItem(storeId, id) {
  try {
    return mapProduct(await getJson(`/catalog/v1/items/${encodeURIComponent(id)}`, {}, storeId));
  } catch (e) {
    if (e instanceof CatalogError && e.status === 404) return null;
    throw e;
  }
}
__name(fetchItem, "fetchItem");

// src/catalog.ts
var PAGE_SIZE = 24;
var PRICE_MAX_AGE_HOURS = 6;
var MAX_REFRESH = 15;
var MAX_BASKET_ITEMS = 200;
var PRODUCT_ID_RE = /^\d{1,12}$/;
async function storeOf(c, userId) {
  const row = await c.env.DB.prepare("SELECT lenta_store_id FROM users WHERE id = ?1").bind(userId).first();
  return row?.lenta_store_id ?? 10;
}
__name(storeOf, "storeOf");
function upstreamError(c, e) {
  if (e instanceof CatalogError) return c.json({ error: "catalog_unavailable", upstreamStatus: e.status }, 502);
  if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) return c.json({ error: "catalog_timeout" }, 504);
  throw e;
}
__name(upstreamError, "upstreamError");
function productStatements(c, p, storeId, now) {
  const db = c.env.DB;
  return [
    db.prepare(
      `INSERT INTO products (product_id, name, image_url, is_weight, package_label, gross_grams, category_id, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(product_id) DO UPDATE SET name = excluded.name, image_url = COALESCE(excluded.image_url, products.image_url),
           is_weight = excluded.is_weight, package_label = excluded.package_label, gross_grams = excluded.gross_grams,
           category_id = excluded.category_id, updated_at = excluded.updated_at`
    ).bind(p.id, p.name, p.imageUrl, p.isWeight ? 1 : 0, p.packageLabel, p.grossGrams, p.categoryId, now),
    db.prepare(
      `INSERT INTO price_observations (product_id, store_id, channel, observed_at, unit_price_kop, unit_regular_kop,
           pack_price_kop, is_promo, is_loyalty_price, in_stock) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
    ).bind(
      p.id,
      storeId,
      CATALOG_CHANNEL,
      now,
      p.unitPriceKop,
      p.unitRegularPriceKop,
      p.packPriceKop,
      p.isPromo ? 1 : 0,
      p.isLoyaltyPrice ? 1 : 0,
      p.inStock ? 1 : 0
    )
  ];
}
__name(productStatements, "productStatements");
var BASKET_SQL = `
  SELECT b.product_id, b.quantity_milli, p.name, p.image_url, p.is_weight, p.package_label, p.gross_grams,
         o.unit_price_kop, o.unit_regular_kop, o.in_stock, o.observed_at
  FROM basket_items b
  JOIN products p ON p.product_id = b.product_id
  JOIN users u ON u.id = b.user_id
  LEFT JOIN price_observations o ON o.id = (
    SELECT id FROM price_observations
    WHERE product_id = b.product_id AND store_id = COALESCE(u.lenta_store_id, 10)
    ORDER BY observed_at DESC, id DESC LIMIT 1)
  WHERE b.user_id = ?1
  ORDER BY b.added_at, b.product_id`;
function basketView(rows) {
  const items = rows.map((r) => {
    const isWeight = r.is_weight === 1;
    const unit = r.unit_price_kop;
    const line = unit === null ? null : mulMilliHalfUp(kopecks(unit), r.quantity_milli);
    return {
      productId: r.product_id,
      name: r.name,
      imageUrl: r.image_url,
      isWeight,
      packageLabel: r.package_label,
      grossGrams: r.gross_grams,
      quantityMilli: r.quantity_milli,
      unitPriceKop: unit,
      unitRegularPriceKop: r.unit_regular_kop,
      inStock: r.in_stock === null ? null : r.in_stock === 1,
      priceObservedAt: r.observed_at,
      lineEstimateKop: line
    };
  });
  const priced = items.filter((i) => i.lineEstimateKop !== null);
  const oldest = priced.reduce((m, i) => m === null || (i.priceObservedAt ?? "") < m ? i.priceObservedAt : m, null);
  return {
    items,
    itemCount: items.length,
    totalEstimateKop: sum(priced.map((i) => kopecks(i.lineEstimateKop))),
    unpricedCount: items.length - priced.length,
    pricesObservedSince: oldest,
    priceSource: "\u041A\u0430\u0442\u0430\u043B\u043E\u0433 \u041B\u0435\u043D\u0442\u044B \u0434\u043B\u044F \u0432\u0430\u0448\u0435\u0433\u043E \u043C\u0430\u0433\u0430\u0437\u0438\u043D\u0430 (\u043A\u0430\u043A \u043D\u0430 lenta.com); \u0446\u0435\u043D\u044B \u043F\u043E \u041A\u0430\u0440\u0442\u0435 \u21161 \u0441 \u043B\u0438\u043C\u0438\u0442\u043E\u043C \u043C\u043E\u0433\u0443\u0442 \u0431\u044B\u0442\u044C \u043D\u0438\u0436\u0435"
  };
}
__name(basketView, "basketView");
function validQuantity(q, isWeight) {
  if (typeof q !== "number" || !Number.isSafeInteger(q) || q < 0 || q > 1e6) return false;
  return isWeight ? q % 10 === 0 : q % 1e3 === 0;
}
__name(validQuantity, "validQuantity");
function registerCatalogRoutes(app2, requireSession2) {
  app2.get("/api/v1/catalog/categories", requireSession2, async (c) => {
    const parent = c.req.query("parentId");
    const parentId = parent === void 0 ? void 0 : Number(parent);
    if (parentId !== void 0 && (!Number.isSafeInteger(parentId) || parentId <= 0)) return c.json({ error: "invalid_request" }, 400);
    try {
      const categories = await fetchCategories(await storeOf(c, c.get("session").userId), parentId);
      c.header("Cache-Control", "private, max-age=3600");
      return c.json({ categories });
    } catch (e) {
      return upstreamError(c, e);
    }
  });
  app2.get("/api/v1/catalog/items", requireSession2, async (c) => {
    const q = (c.req.query("q") ?? "").trim().slice(0, 100);
    const cat = c.req.query("categoryId");
    const categoryId = cat === void 0 ? void 0 : Number(cat);
    const offset = Number(c.req.query("offset") ?? "0");
    if (categoryId !== void 0 && (!Number.isSafeInteger(categoryId) || categoryId <= 0) || !Number.isSafeInteger(offset) || offset < 0 || offset > 5e3) {
      return c.json({ error: "invalid_request" }, 400);
    }
    if (!q && categoryId === void 0) return c.json({ error: "query_or_category_required" }, 400);
    try {
      const r = await fetchItems(await storeOf(c, c.get("session").userId), {
        ...q ? { query: q } : {},
        ...categoryId !== void 0 ? { categoryId } : {},
        offset,
        limit: PAGE_SIZE
      });
      return c.json({ total: r.total, offset, pageSize: PAGE_SIZE, items: r.items });
    } catch (e) {
      return upstreamError(c, e);
    }
  });
  app2.get("/api/v1/catalog/items/:id", requireSession2, async (c) => {
    const id = c.req.param("id") ?? "";
    if (!PRODUCT_ID_RE.test(id)) return c.json({ error: "not_found" }, 404);
    try {
      const storeId = await storeOf(c, c.get("session").userId);
      const p = await fetchItem(storeId, id);
      if (!p) return c.json({ error: "not_found" }, 404);
      await c.env.DB.batch(productStatements(c, p, storeId, nowIso()));
      return c.json({ item: p });
    } catch (e) {
      return upstreamError(c, e);
    }
  });
  app2.get("/api/v1/basket", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const db = c.env.DB;
    let rows = (await db.prepare(BASKET_SQL).bind(userId).all()).results;
    const staleBefore = nowIso(Date.now() - PRICE_MAX_AGE_HOURS * 36e5);
    const stale = rows.filter((r) => r.observed_at === null || r.observed_at < staleBefore).slice(0, MAX_REFRESH);
    if (stale.length > 0 && c.req.query("refresh") !== "0") {
      const storeId = await storeOf(c, userId);
      const now = nowIso();
      const fetched = await Promise.allSettled(stale.map((r) => fetchItem(storeId, r.product_id)));
      const stmts = fetched.flatMap((f) => f.status === "fulfilled" && f.value ? productStatements(c, f.value, storeId, now) : []);
      if (stmts.length > 0) {
        await db.batch(stmts);
        rows = (await db.prepare(BASKET_SQL).bind(userId).all()).results;
      }
    }
    return c.json(basketView(rows));
  });
  app2.put("/api/v1/basket/items/:id", requireSession2, async (c) => {
    const id = c.req.param("id") ?? "";
    if (!PRODUCT_ID_RE.test(id)) return c.json({ error: "not_found" }, 404);
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const quantity = isRecord(parsed.body) ? parsed.body["quantityMilli"] : void 0;
    const userId = c.get("session").userId;
    const db = c.env.DB;
    const now = nowIso();
    if (quantity === 0) {
      await db.prepare("DELETE FROM basket_items WHERE user_id = ?1 AND product_id = ?2").bind(userId, id).run();
      return c.json(basketView((await db.prepare(BASKET_SQL).bind(userId).all()).results));
    }
    let known = await db.prepare(
      `SELECT p.is_weight, (SELECT MAX(observed_at) FROM price_observations o
           WHERE o.product_id = p.product_id AND o.store_id = (SELECT COALESCE(lenta_store_id, 10) FROM users WHERE id = ?2)) AS observed_at
         FROM products p WHERE p.product_id = ?1`
    ).bind(id, userId).first();
    const stmts = [];
    if (!known || !known.observed_at || known.observed_at < nowIso(Date.now() - PRICE_MAX_AGE_HOURS * 36e5)) {
      try {
        const storeId = await storeOf(c, userId);
        const p = await fetchItem(storeId, id);
        if (!p && !known) return c.json({ error: "not_found" }, 404);
        if (p) {
          stmts.push(...productStatements(c, p, storeId, now));
          known = { is_weight: p.isWeight ? 1 : 0, observed_at: now };
        }
      } catch (e) {
        if (!known) return upstreamError(c, e);
      }
    }
    if (!known || !validQuantity(quantity, known.is_weight === 1)) return c.json({ error: "invalid_quantity" }, 400);
    const count = await db.prepare("SELECT COUNT(*) AS n FROM basket_items WHERE user_id = ?1 AND product_id != ?2").bind(userId, id).first();
    if ((count?.n ?? 0) >= MAX_BASKET_ITEMS) return c.json({ error: "basket_full" }, 409);
    stmts.push(
      db.prepare(
        `INSERT INTO basket_items (user_id, product_id, quantity_milli, added_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
           ON CONFLICT(user_id, product_id) DO UPDATE SET quantity_milli = excluded.quantity_milli, updated_at = excluded.updated_at`
      ).bind(userId, id, quantity, now)
    );
    await db.batch(stmts);
    return c.json(basketView((await db.prepare(BASKET_SQL).bind(userId).all()).results));
  });
  app2.post("/api/v1/basket/clear", requireSession2, async (c) => {
    await c.env.DB.prepare("DELETE FROM basket_items WHERE user_id = ?1").bind(c.get("session").userId).run();
    return c.json(basketView([]));
  });
}
__name(registerCatalogRoutes, "registerCatalogRoutes");

// ../../packages/lenta-time/src/index.ts
var LENTA_SOURCE_TIME_ZONE = "Europe/Moscow";
var DEFAULT_ACCOUNTING_TIME_ZONE = "Europe/Moscow";
var LentaTimeError = class extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
  code;
  static {
    __name(this, "LentaTimeError");
  }
  name = "LentaTimeError";
};
var DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?Z$/;
var DATE_RE2 = /^(\d{4})-(\d{2})-(\d{2})$/;
function parseLentaPurchaseTime(deliveryDateTime, deliveryDate, options = {}) {
  if (typeof deliveryDateTime !== "string" || typeof deliveryDate !== "string") {
    throw new LentaTimeError("FORMAT", "DeliveryDateTime and DeliveryDate must be strings");
  }
  const dt = DATETIME_RE.exec(deliveryDateTime);
  if (!dt) {
    throw new LentaTimeError("FORMAT", `Unexpected DeliveryDateTime format: ${JSON.stringify(deliveryDateTime)}`);
  }
  const d = DATE_RE2.exec(deliveryDate);
  if (!d) {
    throw new LentaTimeError("FORMAT", `Unexpected DeliveryDate format: ${JSON.stringify(deliveryDate)}`);
  }
  const [, y, mo, da, h, mi, s, frac] = dt;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(da);
  const hour = Number(h);
  const minute = Number(mi);
  const second = Number(s);
  const millis = Number((frac ?? "").slice(0, 3).padEnd(3, "0"));
  assertCalendar(year, month, day, hour, minute, second);
  const utcEpochMs = wallClockToUtcEpochMs(
    { year, month, day, hour, minute, second, millis },
    LENTA_SOURCE_TIME_ZONE
  );
  const utcDate = toIsoUtc(utcEpochMs).slice(0, 10);
  if (utcDate !== deliveryDate) {
    throw new LentaTimeError(
      "INVARIANT",
      `DeliveryDate ${deliveryDate} is not the UTC date ${utcDate} of DeliveryDateTime ${deliveryDateTime} read as Moscow time (source semantics changed?)`
    );
  }
  const tz = options.accountingTimeZone ?? DEFAULT_ACCOUNTING_TIME_ZONE;
  const local = zonedParts(utcEpochMs, tz);
  return {
    utcInstant: toIsoUtc(utcEpochMs),
    utcEpochMs,
    sourceDateTime: deliveryDateTime,
    sourceDate: deliveryDate,
    localDate: deliveryDateTime.slice(0, 10),
    accountingMonth: `${pad(local.year, 4)}-${pad(local.month, 2)}`
  };
}
__name(parseLentaPurchaseTime, "parseLentaPurchaseTime");
function wallClockToUtcEpochMs(w, timeZone) {
  const naive = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second, w.millis);
  const off1 = offsetMs(naive, timeZone);
  let utc = naive - off1;
  const off2 = offsetMs(utc, timeZone);
  if (off2 !== off1) utc = naive - off2;
  return utc;
}
__name(wallClockToUtcEpochMs, "wallClockToUtcEpochMs");
function offsetMs(utcEpochMs, timeZone) {
  const p = zonedParts(utcEpochMs, timeZone);
  const asIfUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const wholeSeconds = utcEpochMs - (utcEpochMs % 1e3 + 1e3) % 1e3;
  return asIfUtc - wholeSeconds;
}
__name(offsetMs, "offsetMs");
var formatterCache = /* @__PURE__ */ new Map();
function zonedParts(utcEpochMs, timeZone) {
  let f = formatterCache.get(timeZone);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
    } catch {
      throw new LentaTimeError("TIME_ZONE", `Unknown time zone: ${timeZone}`);
    }
    formatterCache.set(timeZone, f);
  }
  const out = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0 };
  for (const part of f.formatToParts(new Date(utcEpochMs))) {
    if (part.type in out) out[part.type] = Number(part.value);
  }
  return out;
}
__name(zonedParts, "zonedParts");
function assertCalendar(year, month, day, hour, minute, second) {
  const t = Date.UTC(year, month - 1, day, hour, minute, second);
  const back = new Date(t);
  if (back.getUTCFullYear() !== year || back.getUTCMonth() !== month - 1 || back.getUTCDate() !== day || back.getUTCHours() !== hour || back.getUTCMinutes() !== minute || back.getUTCSeconds() !== second) {
    throw new LentaTimeError("CALENDAR", "Impossible calendar date or time");
  }
}
__name(assertCalendar, "assertCalendar");
function toIsoUtc(ms) {
  return new Date(ms).toISOString();
}
__name(toIsoUtc, "toIsoUtc");
function pad(n, width) {
  return String(n).padStart(width, "0");
}
__name(pad, "pad");

// ../../packages/lenta-receipts/src/index.ts
var PARSER_VERSION = 1;
var LIMITS = {
  maxLines: 500,
  maxNameLength: 500,
  maxTitleLength: 300,
  maxUrlLength: 1e3
};
var ReceiptParseError = class extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
  code;
  static {
    __name(this, "ReceiptParseError");
  }
  name = "ReceiptParseError";
};
var RECEIPT_ID_RE = /^\d{1,6}(?:\/\d{1,12}){3}$/;
var PRODUCT_ID_RE2 = /^\d{1,12}$/;
function isObj2(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
__name(isObj2, "isObj");
function obj(v, what) {
  if (!isObj2(v)) throw new ReceiptParseError("SHAPE", `${what} must be an object`);
  return v;
}
__name(obj, "obj");
function str(o, key, max, what) {
  const v = o[key];
  if (typeof v !== "string") throw new ReceiptParseError("SHAPE", `${what}.${key} must be a string`);
  if (v.length > max) throw new ReceiptParseError("LIMIT", `${what}.${key} is longer than ${max}`);
  return v;
}
__name(str, "str");
function optStr(o, key, max, what) {
  const v = o[key];
  if (v === void 0 || v === null || v === "") return null;
  return str(o, key, max, what);
}
__name(optStr, "optStr");
function money(o, key, what) {
  let k;
  try {
    k = fromRubJsonNumber(o[key]);
  } catch (e) {
    throw new ReceiptParseError("MONEY", `${what}.${key}: ${e.message}`);
  }
  if (k < 0) throw new ReceiptParseError("NEGATIVE", `${what}.${key} is negative (refunds are not supported yet)`);
  return k;
}
__name(money, "money");
function points(o, key, what) {
  if (!o || o[key] === void 0 || o[key] === null) return 0;
  try {
    return fromRubJsonNumber(o[key]);
  } catch (e) {
    throw new ReceiptParseError("MONEY", `${what}.${key}: ${e.message}`);
  }
}
__name(points, "points");
function receiptId(o, what) {
  const id = o["Id"];
  if (typeof id !== "string" || !RECEIPT_ID_RE.test(id)) {
    throw new ReceiptParseError("ID", `${what}.Id has an unexpected format`);
  }
  return id;
}
__name(receiptId, "receiptId");
function time(dateTime, date, accountingTimeZone) {
  try {
    return parseLentaPurchaseTime(dateTime, date, accountingTimeZone ? { accountingTimeZone } : {});
  } catch (e) {
    if (e instanceof LentaTimeError) throw new ReceiptParseError("TIME", `${e.code}: ${e.message}`);
    throw e;
  }
}
__name(time, "time");
function summarizeListItem(item) {
  const o = obj(item, "list item");
  const sourceReceiptId = receiptId(o, "list item");
  const paySumKop = money(o, "PaySum", "list item");
  const sourceDateTime = str(o, "DeliveryDateTime", 40, "list item");
  const sourceDate = str(o, "DeliveryDate", 20, "list item");
  time(sourceDateTime, sourceDate, void 0);
  return { sourceReceiptId, paySumKop, sourceDateTime, sourceDate };
}
__name(summarizeListItem, "summarizeListItem");
function receiptIdOf(item) {
  if (!isObj2(item)) return null;
  const id = item["Id"];
  return typeof id === "string" && RECEIPT_ID_RE.test(id) ? id : null;
}
__name(receiptIdOf, "receiptIdOf");
function parseLentaReceipt(listItem, detailResponse, options = {}) {
  const sourceReceiptId = receiptIdOf(listItem);
  try {
    return { ok: true, receipt: parseStrict(listItem, detailResponse, options.accountingTimeZone) };
  } catch (e) {
    if (e instanceof ReceiptParseError) return { ok: false, code: e.code, message: e.message, sourceReceiptId };
    throw e;
  }
}
__name(parseLentaReceipt, "parseLentaReceipt");
function parseStrict(listItem, detailResponse, accountingTimeZone) {
  const list = summarizeListItem(listItem);
  const l = listItem;
  const resp = obj(detailResponse, "details response");
  const orders = resp["OrderList"];
  if (!Array.isArray(orders) || orders.length !== 1) {
    throw new ReceiptParseError("SHAPE", "details response must contain exactly one OrderList entry");
  }
  const d = obj(orders[0], "details");
  const t = time(d["DeliveryDateTime"], d["DeliveryDate"], accountingTimeZone);
  const paySumKop = money(d, "PaySum", "details");
  const storeTitle = str(d, "DeliveryStoreTitle", LIMITS.maxTitleLength, "details");
  if (t.sourceDateTime !== list.sourceDateTime || t.sourceDate !== list.sourceDate || paySumKop !== list.paySumKop || storeTitle !== l["DeliveryStoreTitle"]) {
    throw new ReceiptParseError("LIST_DETAIL_MISMATCH", "list item and details disagree on time, amount or store");
  }
  const items = d["OrderItemList"];
  if (!Array.isArray(items)) throw new ReceiptParseError("SHAPE", "details.OrderItemList must be an array");
  if (items.length === 0) throw new ReceiptParseError("EMPTY", "receipt has no lines");
  if (items.length > LIMITS.maxLines) throw new ReceiptParseError("LIMIT", `receipt has more than ${LIMITS.maxLines} lines`);
  const lines = items.map((raw2, i) => parseLine(raw2, i + 1));
  const total = sum(lines.map((x) => x.positionValueKop));
  if (total !== paySumKop) {
    throw new ReceiptParseError("SUM_MISMATCH", `\u03A3 PositionValue (${total}) \u2260 PaySum (${paySumKop}) in kopecks`);
  }
  const loyalty = isObj2(d["Loyalty"]) ? d["Loyalty"] : null;
  return {
    sourceReceiptId: list.sourceReceiptId,
    purchasedAtUtc: t.utcInstant,
    sourceDateTime: t.sourceDateTime,
    sourceDate: t.sourceDate,
    localDate: t.localDate,
    accountingMonth: t.accountingMonth,
    storeTitle,
    storeAddress: optStr(d, "DeliveryAddress", LIMITS.maxTitleLength, "details"),
    storeType: optStr(d, "StoreType", 40, "details"),
    marketType: optStr(d, "MarketType", 10, "details"),
    paySumKop,
    savingKop: money(d, "Saving", "details"),
    savingLentaKop: d["SavingLenta"] === void 0 ? 0 : money(d, "SavingLenta", "details"),
    loyaltyAppliedCenti: points(loyalty, "Applied", "details.Loyalty"),
    loyaltyPointsCenti: points(loyalty, "Points", "details.Loyalty"),
    lines
  };
}
__name(parseStrict, "parseStrict");
function parseLine(raw2, lineNo) {
  const what = `line ${lineNo}`;
  const o = obj(raw2, what);
  const productId = o["Id"];
  if (typeof productId !== "string" || !PRODUCT_ID_RE2.test(productId)) {
    throw new ReceiptParseError("ID", `${what}.Id has an unexpected format`);
  }
  const flag = o["FlagWeightGood"];
  if (flag !== "0" && flag !== "1") throw new ReceiptParseError("FLAG", `${what}.FlagWeightGood must be "0" or "1"`);
  const isWeighted = flag === "1";
  let quantityMilli;
  try {
    quantityMilli = quantityMilliFromJson(o["Quantity"]);
  } catch (e) {
    const q = o["Quantity"];
    if (typeof q === "number" && q < 0) throw new ReceiptParseError("NEGATIVE", `${what}.Quantity is negative`);
    throw new ReceiptParseError("QUANTITY", `${what}.Quantity: ${e.message}`);
  }
  if (quantityMilli <= 0) throw new ReceiptParseError("QUANTITY", `${what}.Quantity must be positive`);
  if (!isWeighted && quantityMilli % 1e3 !== 0) {
    throw new ReceiptParseError("QUANTITY", `${what}: piece item with a fractional quantity`);
  }
  const name = str(o, "Name", LIMITS.maxNameLength, what).trim();
  if (name === "") throw new ReceiptParseError("SHAPE", `${what}.Name is empty`);
  const imageUrl = optStr(o, "ImageSmallUrl", LIMITS.maxUrlLength, what);
  return {
    lineNo,
    productId,
    name,
    isWeighted,
    quantityMilli,
    unitPriceKop: money(o, "Price", what),
    unitPriceWeightKop: money(o, "PriceWeight", what),
    positionValueKop: money(o, "PositionValue", what),
    imageUrl: imageUrl && /^https:\/\//.test(imageUrl) ? imageUrl : null
  };
}
__name(parseLine, "parseLine");
function canonicalReceiptString(r) {
  return JSON.stringify([
    "lenta-receipt-v1",
    r.sourceReceiptId,
    r.sourceDateTime,
    r.sourceDate,
    r.storeTitle,
    r.storeAddress,
    r.storeType,
    r.marketType,
    r.paySumKop,
    r.savingKop,
    r.savingLentaKop,
    r.loyaltyAppliedCenti,
    r.loyaltyPointsCenti,
    r.lines.map((x) => [
      x.lineNo,
      x.productId,
      x.name,
      x.isWeighted ? 1 : 0,
      x.quantityMilli,
      x.unitPriceKop,
      x.unitPriceWeightKop,
      x.positionValueKop
    ])
  ]);
}
__name(canonicalReceiptString, "canonicalReceiptString");

// src/receipts.ts
var MAX_IMAGE_LOOKUPS = 10;
var STALE_AFTER_HOURS = 30;
async function currentMonth(c, userId) {
  const row = await c.env.DB.prepare("SELECT timezone FROM users WHERE id = ?1").bind(userId).first();
  return localDateOf(Date.now(), row?.timezone ?? "Europe/Moscow").slice(0, 7);
}
__name(currentMonth, "currentMonth");
function registerReceiptRoutes(app2, requireSession2) {
  app2.get("/api/v1/sync", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const db = c.env.DB;
    const [state, counts] = await db.batch([
      db.prepare(
        `SELECT last_attempt_at, last_success_at, last_status, last_error_code, reauth_required, consecutive_failures,
             last_client_version FROM sync_state WHERE user_id = ?1`
      ).bind(userId),
      db.prepare(
        `SELECT
             (SELECT COUNT(*) FROM ingest_tokens WHERE user_id = ?1 AND revoked_at IS NULL) AS tokens,
             (SELECT COUNT(*) FROM receipts WHERE user_id = ?1) AS receipts,
             (SELECT COUNT(*) FROM receipt_conflicts WHERE user_id = ?1) AS conflicts,
             (SELECT COUNT(*) FROM receipt_parse_failures WHERE user_id = ?1) AS failures`
      ).bind(userId)
    ]);
    const s = state?.results[0];
    const n = counts?.results[0];
    const staleBefore = new Date(Date.now() - STALE_AFTER_HOURS * 36e5).toISOString();
    const lastSuccessAt = s?.last_success_at ?? null;
    return c.json({
      connected: n.tokens > 0,
      lastAttemptAt: s?.last_attempt_at ?? null,
      lastSuccessAt,
      lastStatus: s?.last_status ?? null,
      lastErrorCode: s?.last_error_code ?? null,
      reauthRequired: s?.reauth_required === 1,
      consecutiveFailures: s?.consecutive_failures ?? 0,
      clientVersion: s?.last_client_version ?? null,
      stale: n.tokens > 0 && (lastSuccessAt === null || lastSuccessAt < staleBefore),
      staleAfterHours: STALE_AFTER_HOURS,
      receipts: n.receipts,
      conflicts: n.conflicts,
      parseFailures: n.failures
    });
  });
  app2.get("/api/v1/spending", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const q = c.req.query("month");
    if (q !== void 0 && !isMonth(q)) return c.json({ error: "invalid_month" }, 400);
    const current = await currentMonth(c, userId);
    const month = q ?? current;
    const prev = shiftMonth(month, -1);
    const db = c.env.DB;
    const [totals, prevTotals, byDay] = await db.batch([
      db.prepare(
        `SELECT COALESCE(SUM(pay_sum_kop), 0) AS total, COALESCE(SUM(saving_kop), 0) AS saving, COUNT(*) AS n
           FROM receipts WHERE user_id = ?1 AND accounting_month = ?2`
      ).bind(userId, month),
      db.prepare("SELECT COALESCE(SUM(pay_sum_kop), 0) AS total, COUNT(*) AS n FROM receipts WHERE user_id = ?1 AND accounting_month = ?2").bind(userId, prev),
      db.prepare(
        `SELECT local_date AS date, SUM(pay_sum_kop) AS total FROM receipts
           WHERE user_id = ?1 AND accounting_month = ?2 GROUP BY local_date ORDER BY local_date`
      ).bind(userId, month)
    ]);
    const t = totals?.results[0];
    const p = prevTotals?.results[0];
    return c.json({
      month,
      isCurrentMonth: month === current,
      totalKop: t.total,
      savingKop: t.saving,
      receiptCount: t.n,
      byDay: (byDay?.results ?? []).map((r) => {
        const row = r;
        return { date: row.date, totalKop: row.total };
      }),
      previous: { month: prev, totalKop: p.total, receiptCount: p.n }
    });
  });
  app2.get("/api/v1/months", requireSession2, async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT accounting_month AS month, SUM(pay_sum_kop) AS total, COUNT(*) AS n FROM receipts
       WHERE user_id = ?1 GROUP BY accounting_month ORDER BY accounting_month DESC`
    ).bind(c.get("session").userId).all();
    return c.json({ months: rows.results.map((r) => ({ month: r.month, totalKop: r.total, receiptCount: r.n })) });
  });
  app2.get("/api/v1/receipts", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const q = c.req.query("month");
    if (q !== void 0 && !isMonth(q)) return c.json({ error: "invalid_month" }, 400);
    const month = q ?? await currentMonth(c, userId);
    const rows = await c.env.DB.prepare(
      `SELECT id, purchased_at_utc, source_datetime, local_date, store_title, store_address, pay_sum_kop, saving_kop, line_count
       FROM receipts WHERE user_id = ?1 AND accounting_month = ?2 ORDER BY purchased_at_utc DESC LIMIT 500`
    ).bind(userId, month).all();
    return c.json({
      month,
      receipts: rows.results.map((r) => ({
        id: r.id,
        purchasedAtUtc: r.purchased_at_utc,
        localDate: r.local_date,
        localTime: r.source_datetime.slice(11, 16),
        // Moscow wall clock (= Lenta UI)
        storeTitle: r.store_title,
        storeAddress: r.store_address,
        paySumKop: r.pay_sum_kop,
        savingKop: r.saving_kop,
        lineCount: r.line_count
      }))
    });
  });
  app2.get("/api/v1/receipts/:id", requireSession2, async (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isSafeInteger(id) || id < 1) return c.json({ error: "not_found" }, 404);
    const userId = c.get("session").userId;
    const db = c.env.DB;
    const [head, lines] = await db.batch([
      db.prepare(
        `SELECT id, source_receipt_id, purchased_at_utc, source_datetime, local_date, accounting_month, store_title,
             store_address, store_type, pay_sum_kop, saving_kop, loyalty_applied_centi, loyalty_points_centi, line_count, imported_at
           FROM receipts WHERE id = ?1 AND user_id = ?2`
      ).bind(id, userId),
      db.prepare(
        `SELECT l.line_no, l.product_id, l.name, l.is_weighted, l.quantity_milli, l.unit_price_kop, l.position_value_kop,
             COALESCE(l.image_url, p.image_url) AS image_url, p.product_id IS NOT NULL AS known
           FROM receipt_lines l JOIN receipts r ON r.id = l.receipt_id
           LEFT JOIN products p ON p.product_id = l.product_id
           WHERE l.receipt_id = ?1 AND r.user_id = ?2 ORDER BY l.line_no`
      ).bind(id, userId)
    ]);
    const h = head?.results[0];
    if (!h) return c.json({ error: "not_found" }, 404);
    const lineRows = lines?.results ?? [];
    const missing = [...new Set(lineRows.filter((l) => !l.image_url && !l.known).map((l) => l.product_id))].slice(0, MAX_IMAGE_LOOKUPS);
    if (missing.length > 0) {
      const store = await db.prepare("SELECT lenta_store_id FROM users WHERE id = ?1").bind(userId).first();
      const storeId = store?.lenta_store_id ?? 10;
      const found = await Promise.allSettled(missing.map((id2) => fetchItem(storeId, id2)));
      const now = nowIso();
      const images = /* @__PURE__ */ new Map();
      const stmts = found.flatMap((f) => {
        if (f.status !== "fulfilled" || !f.value) return [];
        if (f.value.imageUrl) images.set(f.value.id, f.value.imageUrl);
        return productStatements(c, f.value, storeId, now);
      });
      if (stmts.length > 0) await db.batch(stmts);
      for (const l of lineRows) if (!l.image_url) l.image_url = images.get(l.product_id) ?? null;
    }
    return c.json({
      receipt: {
        id: h["id"],
        sourceReceiptId: h["source_receipt_id"],
        purchasedAtUtc: h["purchased_at_utc"],
        localDate: h["local_date"],
        localTime: String(h["source_datetime"]).slice(11, 16),
        accountingMonth: h["accounting_month"],
        storeTitle: h["store_title"],
        storeAddress: h["store_address"],
        storeType: h["store_type"],
        paySumKop: h["pay_sum_kop"],
        savingKop: h["saving_kop"],
        loyaltyAppliedCenti: h["loyalty_applied_centi"],
        loyaltyPointsCenti: h["loyalty_points_centi"],
        lineCount: h["line_count"],
        importedAt: h["imported_at"]
      },
      lines: lineRows.map((l) => {
        return {
          lineNo: l.line_no,
          productId: l.product_id,
          name: l.name,
          isWeighted: l.is_weighted === 1,
          quantityMilli: l.quantity_milli,
          unitPriceKop: l.unit_price_kop,
          positionValueKop: l.position_value_kop,
          imageUrl: l.image_url
        };
      })
    });
  });
}
__name(registerReceiptRoutes, "registerReceiptRoutes");

// src/ingest.ts
var INGEST_TOKEN_PREFIX = "lgai_";
var INGEST_TOKEN_RE = /^Bearer (lgai_[A-Za-z0-9_-]{43})$/;
var CLIENT_VERSION_RE = /^[0-9A-Za-z.+-]{1,20}$/;
var ERROR_CODE_RE = /^[A-Z0-9_]{1,40}$/;
var CLIENT_CONTEXT_RE = /^(app|shortcuts|widget|other)$/;
var DIAG_RE = /^[A-Za-z0-9_.,:;=+\- ]{0,300}$/;
var MAX_LIST_ITEMS = 1e3;
var MAX_DETAILS_PER_CALL = 10;
var DETAILS_BATCH_SIZE = 10;
var FIRST_SYNC_DAYS = 400;
var FULL_SYNC_MIN_SPAN_DAYS = FIRST_SYNC_DAYS - 2;
var REGULAR_SYNC_DAYS = 45;
var LAST_USED_UPDATE_MS = 10 * 6e4;
async function userTimeZone(c, userId) {
  const row = await c.env.DB.prepare("SELECT timezone FROM users WHERE id = ?1").bind(userId).first();
  return row?.timezone ?? "Europe/Moscow";
}
__name(userTimeZone, "userTimeZone");
var requireIngestToken = /* @__PURE__ */ __name(async (c, next) => {
  const m = INGEST_TOKEN_RE.exec(c.req.header("Authorization") ?? "");
  if (!m) return c.json({ error: "invalid_token" }, 401);
  const hash = await tokenHash(m[1]);
  const row = await c.env.DB.prepare(
    "SELECT id, user_id, last_used_at FROM ingest_tokens WHERE token_hash = ?1 AND revoked_at IS NULL"
  ).bind(hash).first();
  if (!row) return c.json({ error: "invalid_token" }, 401);
  const now = Date.now();
  if (!row.last_used_at || row.last_used_at < nowIso(now - LAST_USED_UPDATE_MS)) {
    await c.env.DB.prepare("UPDATE ingest_tokens SET last_used_at = ?2 WHERE id = ?1").bind(row.id, nowIso(now)).run();
  }
  c.set("ingest", { tokenId: row.id, userId: row.user_id });
  await next();
  return void 0;
}, "requireIngestToken");
async function loadRun(c, runId) {
  if (typeof runId !== "number" || !Number.isSafeInteger(runId)) return null;
  const p = c.get("ingest");
  return c.env.DB.prepare("SELECT id, status FROM ingest_runs WHERE id = ?1 AND user_id = ?2 AND token_id = ?3").bind(runId, p.userId, p.tokenId).first();
}
__name(loadRun, "loadRun");
function failureStatement(c, userId, id, code, message, now) {
  return c.env.DB.prepare(
    `INSERT INTO receipt_parse_failures (user_id, source_receipt_id, code, message, parser_version, first_seen_at, last_seen_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
     ON CONFLICT(user_id, source_receipt_id) DO UPDATE SET
       code = excluded.code, message = excluded.message, parser_version = excluded.parser_version,
       last_seen_at = excluded.last_seen_at, attempts = attempts + 1`
  ).bind(userId, id, code, message.slice(0, 300), PARSER_VERSION, now);
}
__name(failureStatement, "failureStatement");
function insertReceiptStatements(c, userId, r, fingerprint, runId, now) {
  const db = c.env.DB;
  const stmts = [
    db.prepare(
      `INSERT INTO receipts (user_id, source, source_receipt_id, fingerprint, parser_version, purchased_at_utc,
           source_datetime, source_date, local_date, accounting_month, store_title, store_address, store_type, market_type,
           pay_sum_kop, saving_kop, saving_lenta_kop, loyalty_applied_centi, loyalty_points_centi, line_count,
           imported_at, ingest_run_id)
         VALUES (?1, 'lenta', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)
         ON CONFLICT(user_id, source, source_receipt_id) DO NOTHING`
    ).bind(
      userId,
      r.sourceReceiptId,
      fingerprint,
      PARSER_VERSION,
      r.purchasedAtUtc,
      r.sourceDateTime,
      r.sourceDate,
      r.localDate,
      r.accountingMonth,
      r.storeTitle,
      r.storeAddress,
      r.storeType,
      r.marketType,
      r.paySumKop,
      r.savingKop,
      r.savingLentaKop,
      r.loyaltyAppliedCenti,
      r.loyaltyPointsCenti,
      r.lines.length,
      now,
      runId
    )
  ];
  for (const l of r.lines) {
    stmts.push(
      db.prepare(
        `INSERT INTO receipt_lines (receipt_id, line_no, product_id, name, is_weighted, quantity_milli,
             unit_price_kop, unit_price_weight_kop, position_value_kop, image_url)
           SELECT id, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12 FROM receipts
           WHERE user_id = ?1 AND source = 'lenta' AND source_receipt_id = ?2 AND fingerprint = ?3
           ON CONFLICT(receipt_id, line_no) DO NOTHING`
      ).bind(
        userId,
        r.sourceReceiptId,
        fingerprint,
        l.lineNo,
        l.productId,
        l.name,
        l.isWeighted ? 1 : 0,
        l.quantityMilli,
        l.unitPriceKop,
        l.unitPriceWeightKop,
        l.positionValueKop,
        l.imageUrl
      )
    );
  }
  stmts.push(
    db.prepare("DELETE FROM receipt_parse_failures WHERE user_id = ?1 AND source_receipt_id = ?2").bind(userId, r.sourceReceiptId)
  );
  return stmts;
}
__name(insertReceiptStatements, "insertReceiptStatements");
function registerIngestRoutes(app2, requireSession2) {
  app2.get("/api/v1/ingest/summary", requireIngestToken, async (c) => {
    const p = c.get("ingest");
    const tz = await userTimeZone(c, p.userId);
    const now = Date.now();
    const month = localDateOf(now, tz).slice(0, 7);
    const prev = shiftMonth(month, -1);
    const db = c.env.DB;
    const [cur, before, state] = await db.batch([
      db.prepare(
        `SELECT COALESCE(SUM(pay_sum_kop), 0) AS total, COALESCE(SUM(saving_kop), 0) AS saving, COUNT(*) AS n,
             MAX(purchased_at_utc) AS last FROM receipts WHERE user_id = ?1 AND accounting_month = ?2`
      ).bind(p.userId, month),
      db.prepare("SELECT COALESCE(SUM(pay_sum_kop), 0) AS total FROM receipts WHERE user_id = ?1 AND accounting_month = ?2").bind(p.userId, prev),
      db.prepare("SELECT last_success_at, last_status, reauth_required FROM sync_state WHERE user_id = ?1").bind(p.userId)
    ]);
    const t = cur?.results[0];
    const b = before?.results[0];
    const s = state?.results[0];
    const lastSuccessAt = s?.last_success_at ?? null;
    return c.json({
      month,
      totalKop: t.total,
      savingKop: t.saving,
      receiptCount: t.n,
      lastPurchaseAtUtc: t.last,
      previousMonth: prev,
      previousTotalKop: b.total,
      lastSuccessAt,
      lastStatus: s?.last_status ?? null,
      reauthRequired: s?.reauth_required === 1,
      stale: lastSuccessAt === null || lastSuccessAt < nowIso(now - STALE_AFTER_HOURS * 36e5)
    });
  });
  app2.get("/api/v1/ingest/config", requireIngestToken, async (c) => {
    const p = c.get("ingest");
    const tz = await userTimeZone(c, p.userId);
    const now = Date.now();
    const st = await c.env.DB.prepare("SELECT full_sync_completed_at FROM sync_state WHERE user_id = ?1").bind(p.userId).first();
    const full = !!st?.full_sync_completed_at;
    const days = full ? REGULAR_SYNC_DAYS : FIRST_SYNC_DAYS;
    return c.json({
      windowStart: localDateOf(now - days * 864e5, tz),
      windowEnd: localDateOf(now + 864e5, tz),
      listPageSize: 20,
      detailsBatchSize: DETAILS_BATCH_SIZE,
      firstSync: !full
    });
  });
  app2.post("/api/v1/ingest/list", requireIngestToken, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    if (!isRecord(b) || typeof b["clientVersion"] !== "string" || !CLIENT_VERSION_RE.test(b["clientVersion"]) || !isIsoDate(b["windowStart"]) || !isIsoDate(b["windowEnd"]) || b["windowStart"] > b["windowEnd"] || typeof b["sessionTokenPresent"] !== "boolean" || !Array.isArray(b["items"]) || b["clientContext"] !== void 0 && (typeof b["clientContext"] !== "string" || !CLIENT_CONTEXT_RE.test(b["clientContext"])) || b["diag"] !== void 0 && (typeof b["diag"] !== "string" || !DIAG_RE.test(b["diag"]))) {
      return c.json({ error: "invalid_request" }, 400);
    }
    const items = b["items"];
    if (items.length > MAX_LIST_ITEMS) return c.json({ error: "too_many_items" }, 413);
    const p = c.get("ingest");
    const now = nowIso();
    const db = c.env.DB;
    const run = await db.prepare(
      `INSERT INTO ingest_runs (user_id, token_id, client_version, started_at, status, window_start, window_end, listed,
           client_context, diag)
         VALUES (?1, ?2, ?3, ?4, 'running', ?5, ?6, ?7, ?8, ?9) RETURNING id`
    ).bind(
      p.userId,
      p.tokenId,
      b["clientVersion"],
      now,
      b["windowStart"],
      b["windowEnd"],
      items.length,
      b["clientContext"] ?? null,
      b["diag"] || null
    ).first();
    const runId = run.id;
    await db.prepare("UPDATE sync_state SET last_attempt_at = ?2, last_status = ?3, last_client_version = ?4 WHERE user_id = ?1").bind(p.userId, now, "running", b["clientVersion"]).run();
    const known = await db.prepare(
      `SELECT source_receipt_id, pay_sum_kop, source_datetime FROM receipts
         WHERE user_id = ?1 AND source = 'lenta' AND source_date >= ?2`
    ).bind(p.userId, b["windowStart"]).all();
    const knownById = new Map(known.results.map((r) => [r.source_receipt_id, r]));
    const windowEnd = b["windowEnd"];
    const heldInWindow = known.results.some((r) => r.source_datetime.slice(0, 10) <= windowEnd);
    if (!b["sessionTokenPresent"] || items.length === 0 && heldInWindow) {
      const reason = b["sessionTokenPresent"] ? "EMPTY_LIST_WITH_KNOWN_RECEIPTS" : "NO_SESSION_TOKEN";
      await db.batch([
        db.prepare("UPDATE ingest_runs SET status = 'reauth_required', finished_at = ?2, error_code = ?3 WHERE id = ?1").bind(runId, now, reason),
        db.prepare(
          `UPDATE sync_state SET reauth_required = 1, last_status = 'reauth_required', last_error_code = ?2,
               consecutive_failures = consecutive_failures + 1 WHERE user_id = ?1`
        ).bind(p.userId, reason)
      ]);
      return c.json({ runId, reauthRequired: true, reason, need: [] });
    }
    const failures = await db.prepare("SELECT source_receipt_id FROM receipt_parse_failures WHERE user_id = ?1").bind(p.userId).all();
    const failed = new Set(failures.results.map((r) => r.source_receipt_id));
    const need = /* @__PURE__ */ new Set();
    const stmts = [];
    let invalid = 0;
    for (const item of items) {
      try {
        const s = summarizeListItem(item);
        const k = knownById.get(s.sourceReceiptId);
        if (!k || failed.has(s.sourceReceiptId) || k.pay_sum_kop !== s.paySumKop || k.source_datetime !== s.sourceDateTime) {
          need.add(s.sourceReceiptId);
        }
      } catch (e) {
        if (!(e instanceof ReceiptParseError)) throw e;
        invalid++;
        const id = receiptIdOf(item);
        if (id) stmts.push(failureStatement(c, p.userId, id, e.code, `list: ${e.message}`, now));
      }
    }
    stmts.push(
      db.prepare("UPDATE ingest_runs SET requested = ?2, failed = ?3 WHERE id = ?1").bind(runId, need.size, invalid)
    );
    await db.batch(stmts);
    return c.json({ runId, reauthRequired: false, need: [...need], detailsBatchSize: DETAILS_BATCH_SIZE });
  });
  app2.post("/api/v1/ingest/details", requireIngestToken, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    if (!isRecord(b) || !Array.isArray(b["receipts"])) return c.json({ error: "invalid_request" }, 400);
    const pairs = b["receipts"];
    if (pairs.length === 0 || pairs.length > MAX_DETAILS_PER_CALL) return c.json({ error: "invalid_batch_size" }, 400);
    const run = await loadRun(c, b["runId"]);
    if (!run) return c.json({ error: "unknown_run" }, 404);
    if (run.status !== "running") return c.json({ error: "run_finished" }, 409);
    const p = c.get("ingest");
    const tz = await userTimeZone(c, p.userId);
    const db = c.env.DB;
    const now = nowIso();
    const results = [];
    const counts = { imported: 0, unchanged: 0, conflicts: 0, failed: 0 };
    const tail = [];
    const conflict = /* @__PURE__ */ __name((id, existingFp, incomingFp) => {
      tail.push(
        db.prepare(
          `INSERT INTO receipt_conflicts (user_id, source_receipt_id, existing_fingerprint, incoming_fingerprint, detected_at, ingest_run_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT DO NOTHING`
        ).bind(p.userId, id, existingFp, incomingFp, now, run.id)
      );
      counts.conflicts++;
      results.push({ id, result: "conflict" });
    }, "conflict");
    const parsedPairs = pairs.map(
      (pair) => parseLentaReceipt(isRecord(pair) ? pair["listItem"] : void 0, isRecord(pair) ? pair["details"] : void 0, {
        accountingTimeZone: tz
      })
    );
    const ids = [...new Set(parsedPairs.flatMap((r) => r.ok ? [r.receipt.sourceReceiptId] : []))];
    const existing = /* @__PURE__ */ new Map();
    if (ids.length > 0) {
      const rows = await db.prepare(
        `SELECT source_receipt_id, fingerprint FROM receipts WHERE user_id = ?1 AND source = 'lenta'
           AND source_receipt_id IN (${ids.map((_, i) => `?${i + 2}`).join(", ")})`
      ).bind(p.userId, ...ids).all();
      for (const r of rows.results) existing.set(r.source_receipt_id, r.fingerprint);
    }
    for (const r of parsedPairs) {
      if (!r.ok) {
        counts.failed++;
        results.push({ id: r.sourceReceiptId, result: "failed", code: r.code });
        if (r.sourceReceiptId) tail.push(failureStatement(c, p.userId, r.sourceReceiptId, r.code, r.message, now));
        continue;
      }
      const receipt = r.receipt;
      const fingerprint = await sha256Hex(canonicalReceiptString(receipt));
      const known = existing.get(receipt.sourceReceiptId);
      if (known === fingerprint) {
        tail.push(
          db.prepare("DELETE FROM receipt_parse_failures WHERE user_id = ?1 AND source_receipt_id = ?2").bind(p.userId, receipt.sourceReceiptId)
        );
        counts.unchanged++;
        results.push({ id: receipt.sourceReceiptId, result: "unchanged" });
        continue;
      }
      if (known !== void 0) {
        conflict(receipt.sourceReceiptId, known, fingerprint);
        continue;
      }
      const res = await db.batch(insertReceiptStatements(c, p.userId, receipt, fingerprint, run.id, now));
      if (res[0]?.meta.changes === 1) {
        existing.set(receipt.sourceReceiptId, fingerprint);
        counts.imported++;
        results.push({ id: receipt.sourceReceiptId, result: "imported" });
        continue;
      }
      const winner = await db.prepare("SELECT fingerprint FROM receipts WHERE user_id = ?1 AND source = 'lenta' AND source_receipt_id = ?2").bind(p.userId, receipt.sourceReceiptId).first();
      existing.set(receipt.sourceReceiptId, winner?.fingerprint ?? fingerprint);
      if (winner && winner.fingerprint !== fingerprint) {
        conflict(receipt.sourceReceiptId, winner.fingerprint, fingerprint);
      } else {
        counts.unchanged++;
        results.push({ id: receipt.sourceReceiptId, result: "unchanged" });
      }
    }
    tail.push(
      db.prepare(
        `UPDATE ingest_runs SET imported = imported + ?2, unchanged = unchanged + ?3, conflicts = conflicts + ?4,
             failed = failed + ?5 WHERE id = ?1`
      ).bind(run.id, counts.imported, counts.unchanged, counts.conflicts, counts.failed)
    );
    await db.batch(tail);
    return c.json({ runId: run.id, results });
  });
  app2.post("/api/v1/ingest/finish", requireIngestToken, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    const status = isRecord(b) ? b["status"] : void 0;
    if (!isRecord(b) || status !== "ok" && status !== "error" && status !== "reauth_required") {
      return c.json({ error: "invalid_request" }, 400);
    }
    const errorCode = b["errorCode"];
    if (errorCode !== void 0 && (typeof errorCode !== "string" || !ERROR_CODE_RE.test(errorCode))) {
      return c.json({ error: "invalid_request" }, 400);
    }
    const message = typeof b["message"] === "string" ? b["message"].slice(0, 300) : null;
    const p = c.get("ingest");
    const db = c.env.DB;
    const now = nowIso();
    let runId;
    if (b["runId"] === void 0 || b["runId"] === null) {
      const clientVersion = typeof b["clientVersion"] === "string" && CLIENT_VERSION_RE.test(b["clientVersion"]) ? b["clientVersion"] : "unknown";
      const created = await db.prepare(
        `INSERT INTO ingest_runs (user_id, token_id, client_version, started_at, status) VALUES (?1, ?2, ?3, ?4, 'running') RETURNING id`
      ).bind(p.userId, p.tokenId, clientVersion, now).first();
      runId = created.id;
    } else {
      const run = await loadRun(c, b["runId"]);
      if (!run) return c.json({ error: "unknown_run" }, 404);
      if (run.status !== "running") return c.json({ ok: true, runId: run.id, alreadyFinished: true });
      runId = run.id;
    }
    const stmts = [
      db.prepare("UPDATE ingest_runs SET status = ?2, finished_at = ?3, error_code = ?4, message = ?5 WHERE id = ?1").bind(runId, status, now, errorCode ?? null, message)
    ];
    if (status === "ok") {
      stmts.push(
        db.prepare(
          `UPDATE sync_state SET last_status = 'ok', last_success_at = ?2, last_attempt_at = ?2, reauth_required = 0,
               consecutive_failures = 0, last_error_code = NULL,
               full_sync_completed_at = COALESCE(full_sync_completed_at, (
                 SELECT ?2 FROM ingest_runs WHERE id = ?3
                 AND julianday(window_end) - julianday(window_start) >= ?4))
             WHERE user_id = ?1`
        ).bind(p.userId, now, runId, FULL_SYNC_MIN_SPAN_DAYS)
      );
    } else {
      stmts.push(
        db.prepare(
          `UPDATE sync_state SET last_status = ?2, last_attempt_at = ?3, last_error_code = ?4,
               reauth_required = CASE WHEN ?2 = 'reauth_required' THEN 1 ELSE reauth_required END,
               consecutive_failures = consecutive_failures + 1 WHERE user_id = ?1`
        ).bind(p.userId, status, now, errorCode ?? (status === "reauth_required" ? "REAUTH" : "CLIENT_ERROR"))
      );
    }
    await db.batch(stmts);
    return c.json({ ok: true, runId });
  });
  app2.get("/api/v1/ingest-tokens", requireSession2, async (c) => {
    const rows = await c.env.DB.prepare(
      "SELECT id, label, created_at, last_used_at, revoked_at FROM ingest_tokens WHERE user_id = ?1 ORDER BY id DESC"
    ).bind(c.get("session").userId).all();
    return c.json({
      tokens: rows.results.map((r) => ({
        id: r.id,
        label: r.label,
        createdAt: r.created_at,
        lastUsedAt: r.last_used_at,
        revokedAt: r.revoked_at
      }))
    });
  });
  app2.post("/api/v1/ingest-tokens", requireSession2, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const label = isRecord(parsed.body) ? parsed.body["label"] : void 0;
    if (typeof label !== "string" || label.trim().length < 1 || label.trim().length > 60) {
      return c.json({ error: "invalid_request" }, 400);
    }
    const userId = c.get("session").userId;
    const active = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM ingest_tokens WHERE user_id = ?1 AND revoked_at IS NULL").bind(userId).first();
    if ((active?.n ?? 0) >= 5) return c.json({ error: "too_many_tokens" }, 409);
    const token = INGEST_TOKEN_PREFIX + randomToken();
    const now = nowIso();
    const row = await c.env.DB.prepare(
      "INSERT INTO ingest_tokens (token_hash, user_id, label, created_at) VALUES (?1, ?2, ?3, ?4) RETURNING id"
    ).bind(await tokenHash(token), userId, label.trim(), now).first();
    const origin = new URL(c.req.url).origin;
    const setupCode = "LGA1." + base64url2(JSON.stringify({ u: origin, t: token }));
    return c.json({ id: row.id, label: label.trim(), createdAt: now, token, setupCode }, 201);
  });
  app2.post("/api/v1/ingest-tokens/:id/revoke", requireSession2, async (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isSafeInteger(id) || id < 1) return c.json({ error: "not_found" }, 404);
    const res = await c.env.DB.prepare(
      "UPDATE ingest_tokens SET revoked_at = ?3 WHERE id = ?1 AND user_id = ?2 AND revoked_at IS NULL"
    ).bind(id, c.get("session").userId, nowIso()).run();
    if (!res.meta.changes) return c.json({ error: "not_found" }, 404);
    return c.json({ ok: true });
  });
}
__name(registerIngestRoutes, "registerIngestRoutes");
function base64url2(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(base64url2, "base64url");

// src/ai-recipes.ts
var DEFAULT_AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
var FALLBACK_AI_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
var JSON_MODE_MODELS = /* @__PURE__ */ new Set(["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct"]);
var UNITS = ["\u0433", "\u043A\u0433", "\u043C\u043B", "\u043B", "\u0448\u0442", "\u0441\u0442.\u043B.", "\u0447.\u043B.", "\u043F\u043E \u0432\u043A\u0443\u0441\u0443"];
var DIFFICULTIES = ["\u043B\u0435\u0433\u043A\u043E", "\u0441\u0440\u0435\u0434\u043D\u0435", "\u0441\u043B\u043E\u0436\u043D\u043E"];
var MIN_INGREDIENTS = 5;
var MIN_STEPS = 3;
var AIRFRYER_RE = /аэрогрил|аэрофрит|air ?fryer/i;
var isObj3 = /* @__PURE__ */ __name((v) => typeof v === "object" && v !== null && !Array.isArray(v), "isObj");
var clean = /* @__PURE__ */ __name((v, max) => {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s.length > 0 && s.length <= max ? s : null;
}, "clean");
var UNIT_ALIASES = {
  \u0433: "\u0433",
  \u0433\u0440: "\u0433",
  \u0433\u0440\u0430\u043C\u043C: "\u0433",
  \u0433\u0440\u0430\u043C\u043C\u043E\u0432: "\u0433",
  \u043A\u0433: "\u043A\u0433",
  \u043C\u043B: "\u043C\u043B",
  \u043B: "\u043B",
  \u043B\u0438\u0442\u0440: "\u043B",
  \u0448\u0442: "\u0448\u0442",
  "\u0448\u0442.": "\u0448\u0442",
  \u0448\u0442\u0443\u043A\u0430: "\u0448\u0442",
  \u0448\u0442\u0443\u043A\u0438: "\u0448\u0442",
  "\u0441\u0442.\u043B.": "\u0441\u0442.\u043B.",
  "\u0441\u0442. \u043B.": "\u0441\u0442.\u043B.",
  "\u0441\u0442.\u043B": "\u0441\u0442.\u043B.",
  "\u0447.\u043B.": "\u0447.\u043B.",
  "\u0447. \u043B.": "\u0447.\u043B.",
  "\u0447.\u043B": "\u0447.\u043B.",
  "\u043F\u043E \u0432\u043A\u0443\u0441\u0443": "\u043F\u043E \u0432\u043A\u0443\u0441\u0443"
};
var reject = /* @__PURE__ */ __name((why, code) => {
  why?.push(code);
  return null;
}, "reject");
function validateRecipe(raw2, why) {
  if (!isObj3(raw2)) return reject(why, `not_object`);
  const title = clean(raw2["title"], 120);
  const summary = clean(raw2["summary"], 300) ?? "";
  const time2 = raw2["timeMinutes"];
  const servings = raw2["servings"];
  const difficulty = typeof raw2["difficulty"] === "string" ? raw2["difficulty"].trim().toLowerCase() : "";
  const kcal = raw2["kcalPerServing"];
  if (!title || typeof time2 !== "number" || !Number.isInteger(time2) || time2 < 5 || time2 > 480) return reject(why, `title_or_time`);
  if (typeof servings !== "number" || !Number.isInteger(servings) || servings < 1 || servings > 12) return reject(why, `servings`);
  if (!DIFFICULTIES.includes(difficulty)) return reject(why, `difficulty`);
  const tags = Array.isArray(raw2["tags"]) ? raw2["tags"].map((t) => clean(t, 30)).filter((t) => !!t).slice(0, 6) : [];
  const ingRaw = raw2["ingredients"];
  if (!Array.isArray(ingRaw) || ingRaw.length < MIN_INGREDIENTS || ingRaw.length > 20) return reject(why, `ingredients_count`);
  const ingredients = [];
  for (const i of ingRaw) {
    if (!isObj3(i)) return reject(why, `ingredient_shape`);
    const name = clean(i["name"], 60);
    const unitRaw = typeof i["unit"] === "string" ? i["unit"].trim().toLowerCase() : "";
    const unit = UNIT_ALIASES[unitRaw];
    const amount = i["amount"];
    if (!name || !unit) return reject(why, `ingredient_name_or_unit:${String(isObj3(i) ? i["unit"] : "").slice(0, 12)}`);
    let amt = null;
    if (unit !== "\u043F\u043E \u0432\u043A\u0443\u0441\u0443") {
      if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 1e4) return reject(why, `ingredient_amount`);
      amt = Math.trunc(amount * 100) / 100;
    }
    ingredients.push({
      name,
      amount: amt,
      unit,
      searchQuery: clean(i["searchQuery"], 60) ?? name,
      optional: i["optional"] === true
    });
  }
  const stepsRaw = raw2["steps"];
  if (!Array.isArray(stepsRaw) || stepsRaw.length < MIN_STEPS || stepsRaw.length > 15) return reject(why, `steps_count`);
  const steps = stepsRaw.map((s) => clean(typeof s === "string" ? s.replace(/^\s*шаг\s*\d+\s*[:.)-]\s*/i, "") : s, 400));
  if (steps.some((s) => !s || s.length < 15)) return reject(why, `step_too_short`);
  if (steps.reduce((a, s) => a + s.length, 0) < steps.length * 40) return reject(why, `steps_too_vague`);
  return {
    title,
    summary,
    timeMinutes: time2,
    servings,
    difficulty,
    kcalPerServing: typeof kcal === "number" && Number.isInteger(kcal) && kcal >= 10 && kcal <= 3e3 ? kcal : null,
    tags,
    ingredients,
    steps,
    photoPrompt: clean(raw2["photoPrompt"], 400)
  };
}
__name(validateRecipe, "validateRecipe");
function extractJson(reply) {
  if (isObj3(reply)) return reply;
  if (typeof reply !== "string") return null;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(reply);
  const text = fenced ? fenced[1] : reply;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}
__name(extractJson, "extractJson");
function replyOf(res) {
  if (typeof res === "string") return res;
  if (!isObj3(res)) return null;
  if ("response" in res) return res["response"];
  const choices = res["choices"];
  if (Array.isArray(choices) && isObj3(choices[0])) {
    const msg = choices[0]["message"];
    if (isObj3(msg)) return msg["content"];
    return choices[0]["text"];
  }
  return null;
}
__name(replyOf, "replyOf");
function parseRecipes(res) {
  const json = extractJson(replyOf(res));
  const list = isObj3(json) && Array.isArray(json["recipes"]) ? json["recipes"] : Array.isArray(json) ? json : [];
  const recipes = [];
  const reasons = [];
  let rejected = 0;
  for (const r of list) {
    const v = validateRecipe(r, reasons);
    if (v) recipes.push(v);
    else rejected++;
  }
  return { recipes, rejected, reasons };
}
__name(parseRecipes, "parseRecipes");
function buildPrompt(ctx) {
  const system = "\u0422\u044B \u2014 \u043A\u0443\u043B\u0438\u043D\u0430\u0440\u043D\u044B\u0439 \u043F\u043E\u043C\u043E\u0449\u043D\u0438\u043A \u0434\u043B\u044F \u0434\u043E\u043C\u0430\u0448\u043D\u0435\u0439 \u043A\u0443\u0445\u043D\u0438 \u0432 \u0420\u043E\u0441\u0441\u0438\u0438. \u041F\u0440\u0435\u0434\u043B\u0430\u0433\u0430\u0435\u0448\u044C \u043F\u0440\u043E\u0441\u0442\u044B\u0435, \u0440\u0435\u0430\u043B\u0438\u0441\u0442\u0438\u0447\u043D\u044B\u0435 \u0440\u0435\u0446\u0435\u043F\u0442\u044B \u0438\u0437 \u043F\u0440\u043E\u0434\u0443\u043A\u0442\u043E\u0432, \u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u043F\u0440\u043E\u0434\u0430\u044E\u0442\u0441\u044F \u0432 \u0433\u0438\u043F\u0435\u0440\u043C\u0430\u0440\u043A\u0435\u0442\u0435 \xAB\u041B\u0435\u043D\u0442\u0430\xBB. \u041E\u0442\u0432\u0435\u0447\u0430\u0435\u0448\u044C \u0441\u0442\u0440\u043E\u0433\u043E \u043E\u0434\u043D\u0438\u043C JSON-\u043E\u0431\u044A\u0435\u043A\u0442\u043E\u043C \u0431\u0435\u0437 \u043F\u043E\u044F\u0441\u043D\u0435\u043D\u0438\u0439. \u041D\u0438\u043A\u043E\u0433\u0434\u0430 \u043D\u0435 \u0443\u043A\u0430\u0437\u044B\u0432\u0430\u0439 \u0446\u0435\u043D\u044B, \u0441\u0442\u043E\u0438\u043C\u043E\u0441\u0442\u044C \u0438\u043B\u0438 \u043C\u0430\u0433\u0430\u0437\u0438\u043D\u044B.";
  const hasAirfryer = AIRFRYER_RE.test(ctx.foodNotes);
  const intro = ctx.dishes?.length ? [
    `\u041D\u0430\u043F\u0438\u0448\u0438 \u0440\u0435\u0446\u0435\u043F\u0442\u044B \u0440\u043E\u0432\u043D\u043E \u044D\u0442\u0438\u0445 \u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0445 \u0431\u043B\u044E\u0434, \u043F\u043E \u043E\u0434\u043D\u043E\u043C\u0443 \u043D\u0430 \u043A\u0430\u0436\u0434\u043E\u0435, \u0432 \u044D\u0442\u043E\u043C \u043F\u043E\u0440\u044F\u0434\u043A\u0435, \u043D\u0430 ${ctx.servings} \u043F\u043E\u0440\u0446.:`,
    ...ctx.dishes.map(
      (d, i) => `${i + 1}) ${d.name}` + (hasAirfryer ? d.airfryer ? " (\u043C\u043E\u0436\u043D\u043E \u043F\u0440\u0438\u0433\u043E\u0442\u043E\u0432\u0438\u0442\u044C \u0432 \u0430\u044D\u0440\u043E\u0433\u0440\u0438\u043B\u0435)" : " (\u0430\u044D\u0440\u043E\u0433\u0440\u0438\u043B\u044C \u043D\u0435 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u044C)" : "")
    ),
    "title \u2014 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0431\u043B\u044E\u0434\u0430 \u0438\u0437 \u0441\u043F\u0438\u0441\u043A\u0430 (\u043C\u043E\u0436\u043D\u043E \u0443\u0442\u043E\u0447\u043D\u0438\u0442\u044C \u0433\u0430\u0440\u043D\u0438\u0440). \u042D\u0442\u043E \u043A\u043B\u0430\u0441\u0441\u0438\u0447\u0435\u0441\u043A\u0438\u0435 \u0431\u043B\u044E\u0434\u0430: \u0434\u0430\u0439 \u0442\u0440\u0430\u0434\u0438\u0446\u0438\u043E\u043D\u043D\u044B\u0439, \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043D\u044B\u0439 \u0440\u0435\u0446\u0435\u043F\u0442 \u0441 \u043F\u0440\u0430\u0432\u0438\u043B\u044C\u043D\u043E\u0439 \u0442\u0435\u0445\u043D\u0438\u043A\u043E\u0439 \u2014 \u0441\u0443\u043F\u044B \u0432\u0430\u0440\u044F\u0442 \u0432 \u043A\u0430\u0441\u0442\u0440\u044E\u043B\u0435 \u043D\u0430 \u043F\u043B\u0438\u0442\u0435, \u043A\u043E\u0442\u043B\u0435\u0442\u044B \u0438 \u043E\u0442\u0431\u0438\u0432\u043D\u044B\u0435 \u0436\u0430\u0440\u044F\u0442 \u043D\u0430 \u0441\u043A\u043E\u0432\u043E\u0440\u043E\u0434\u0435, \u0437\u0430\u043F\u0435\u043A\u0430\u043D\u043A\u0438 \u043F\u0435\u043A\u0443\u0442 \u0432 \u0434\u0443\u0445\u043E\u0432\u043A\u0435."
  ] : [`\u041F\u0440\u0435\u0434\u043B\u043E\u0436\u0438 ${ctx.count} \u0440\u0430\u0437\u043D\u044B\u0445 \u043A\u043B\u0430\u0441\u0441\u0438\u0447\u0435\u0441\u043A\u0438\u0445 \u0431\u043B\u044E\u0434 \u0434\u043E\u043C\u0430\u0448\u043D\u0435\u0439 \u043A\u0443\u0445\u043D\u0438 \u043D\u0430 ${ctx.servings} \u043F\u043E\u0440\u0446.: \u043E\u0434\u043D\u043E \u0433\u043E\u0440\u044F\u0447\u0435\u0435 \u0432\u0442\u043E\u0440\u043E\u0435, \u043E\u0434\u0438\u043D \u0441\u0443\u043F \u0438\u043B\u0438 \u0441\u0430\u043B\u0430\u0442 \u0438 \u043E\u0434\u043D\u043E \u0431\u043B\u044E\u0434\u043E \u043D\u0430 \u0437\u0430\u0432\u0442\u0440\u0430\u043A.`];
  const lines = [
    ...intro,
    "\u041A\u0430\u0436\u0434\u044B\u0439 \u0440\u0435\u0446\u0435\u043F\u0442 \u2014 5\u201312 \u0438\u043D\u0433\u0440\u0435\u0434\u0438\u0435\u043D\u0442\u043E\u0432 \u0438\u0437 \u0441\u044B\u0440\u044B\u0445 \u043F\u0440\u043E\u0434\u0443\u043A\u0442\u043E\u0432, 4\u20138 \u043A\u043E\u043D\u043A\u0440\u0435\u0442\u043D\u044B\u0445 \u0448\u0430\u0433\u043E\u0432: \u0447\u0442\u043E \u043D\u0430\u0440\u0435\u0437\u0430\u0442\u044C, \u043A\u0430\u043A, \u0441\u043A\u043E\u043B\u044C\u043A\u043E \u043C\u0438\u043D\u0443\u0442, \u043D\u0430 \u043A\u0430\u043A\u043E\u043C \u043E\u0433\u043D\u0435 \u0438\u043B\u0438 \u043F\u0440\u0438 \u043A\u0430\u043A\u043E\u0439 \u0442\u0435\u043C\u043F\u0435\u0440\u0430\u0442\u0443\u0440\u0435.",
    `\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u0430 \u0440\u0435\u0430\u043B\u0438\u0441\u0442\u0438\u0447\u043D\u044B\u0435 \u0434\u043B\u044F ${ctx.servings} \u043F\u043E\u0440\u0446. (\u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440, 150\u2013200 \u0433 \u043C\u044F\u0441\u0430 \u0438\u043B\u0438 \u0440\u044B\u0431\u044B \u0438 60\u201380 \u0433 \u043A\u0440\u0443\u043F\u044B \u0438\u043B\u0438 \u043C\u0430\u043A\u0430\u0440\u043E\u043D \u043D\u0430 \u043F\u043E\u0440\u0446\u0438\u044E).`,
    "\u041D\u0435 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439 \u043C\u0430\u0433\u0430\u0437\u0438\u043D\u043D\u044B\u0435 \u043F\u043E\u043B\u0443\u0444\u0430\u0431\u0440\u0438\u043A\u0430\u0442\u044B \u0438 \u0433\u043E\u0442\u043E\u0432\u0443\u044E \u0435\u0434\u0443 \u043A\u0430\u043A \u0438\u043D\u0433\u0440\u0435\u0434\u0438\u0435\u043D\u0442\u044B (\u0433\u043E\u0442\u043E\u0432\u0430\u044F \u043F\u0438\u0446\u0446\u0430, \u043F\u0435\u043B\u044C\u043C\u0435\u043D\u0438, \u043D\u0430\u0433\u0433\u0435\u0442\u0441\u044B, \u0433\u043E\u0442\u043E\u0432\u044B\u0435 \u0441\u0430\u043B\u0430\u0442\u044B).",
    hasAirfryer ? "\u0410\u044D\u0440\u043E\u0433\u0440\u0438\u043B\u044C \u2014 \u044D\u0442\u043E \u043A\u043E\u043C\u043F\u0430\u043A\u0442\u043D\u0430\u044F \u043A\u043E\u043D\u0432\u0435\u043A\u0446\u0438\u043E\u043D\u043D\u0430\u044F \u0434\u0443\u0445\u043E\u0432\u043A\u0430: \u0432 \u043D\u0451\u043C \u0437\u0430\u043F\u0435\u043A\u0430\u044E\u0442 \u0438 \u0436\u0430\u0440\u044F\u0442 \u043C\u044F\u0441\u043E, \u0440\u044B\u0431\u0443, \u043E\u0432\u043E\u0449\u0438, \u043A\u0430\u0440\u0442\u043E\u0444\u0435\u043B\u044C; \u0441\u0443\u043F\u044B, \u043A\u0430\u0448\u0438, \u043C\u0430\u043A\u0430\u0440\u043E\u043D\u044B \u0438 \u0441\u043E\u0443\u0441\u044B \u0432 \u043D\u0451\u043C \u043D\u0435 \u0433\u043E\u0442\u043E\u0432\u044F\u0442." : "",
    ctx.frequentProducts.length ? `\u0414\u043B\u044F \u0441\u043F\u0440\u0430\u0432\u043A\u0438, \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C \u0447\u0430\u0441\u0442\u043E \u043F\u043E\u043A\u0443\u043F\u0430\u0435\u0442: ${ctx.frequentProducts.join(", ")}. \u0415\u0441\u043B\u0438 \u043F\u0440\u043E\u0434\u0443\u043A\u0442 \u0435\u0441\u0442\u0435\u0441\u0442\u0432\u0435\u043D\u043D\u043E \u043F\u043E\u0434\u0445\u043E\u0434\u0438\u0442 \u0431\u043B\u044E\u0434\u0443 \u2014 \u043C\u043E\u0436\u043D\u043E \u0435\u0433\u043E \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u044C.` : "",
    !ctx.dishes?.length && ctx.promoProducts?.length ? `\u0414\u043B\u044F \u0441\u043F\u0440\u0430\u0432\u043A\u0438, \u0441\u0435\u0439\u0447\u0430\u0441 \u0432 \u041B\u0435\u043D\u0442\u0435 \u043F\u043E \u0430\u043A\u0446\u0438\u0438: ${ctx.promoProducts.join(", ")}. \u0412 \u043E\u0434\u043D\u043E\u043C \u0438\u0437 \u0440\u0435\u0446\u0435\u043F\u0442\u043E\u0432 (\u043D\u0435 \u0432\u043E \u0432\u0441\u0435\u0445) \u043C\u043E\u0436\u043D\u043E \u0432\u0437\u044F\u0442\u044C 1\u20132 \u043F\u0440\u043E\u0434\u0443\u043A\u0442\u0430 \u0438\u0437 \u044D\u0442\u043E\u0433\u043E \u0441\u043F\u0438\u0441\u043A\u0430 \u2014 \u0442\u043E\u043B\u044C\u043A\u043E \u0435\u0441\u043B\u0438 \u043E\u043D\u0438 \u0435\u0441\u0442\u0435\u0441\u0442\u0432\u0435\u043D\u043D\u043E \u043F\u043E\u0434\u0445\u043E\u0434\u044F\u0442 \u043A \u043A\u043B\u0430\u0441\u0441\u0438\u0447\u0435\u0441\u043A\u043E\u043C\u0443 \u0431\u043B\u044E\u0434\u0443. \u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438\u043D\u0433\u0440\u0435\u0434\u0438\u0435\u043D\u0442\u0430 \u043F\u0438\u0448\u0438 \u043E\u0431\u044B\u0447\u043D\u044B\u043C \u0441\u043B\u043E\u0432\u043E\u043C (\u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440, \xAB\u0421\u043B\u0438\u0432\u043A\u0438\xBB, \u0430 \u043D\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0442\u043E\u0432\u0430\u0440\u0430).` : "",
    !ctx.dishes?.length && ctx.liked.length ? `\u041F\u043E\u043D\u0440\u0430\u0432\u0438\u043B\u0438\u0441\u044C \u0431\u043B\u044E\u0434\u0430: ${ctx.liked.join("; ")}. \u041F\u0440\u0435\u0434\u043B\u0430\u0433\u0430\u0439 \u043F\u043E\u0445\u043E\u0436\u0435\u0435 \u043F\u043E \u0434\u0443\u0445\u0443, \u043D\u043E \u043D\u0435 \u043F\u043E\u0432\u0442\u043E\u0440\u044F\u0439.` : "",
    !ctx.dishes?.length && ctx.disliked.length ? `\u041D\u0435 \u043F\u043E\u043D\u0440\u0430\u0432\u0438\u043B\u0438\u0441\u044C: ${ctx.disliked.join("; ")}. \u0418\u0437\u0431\u0435\u0433\u0430\u0439 \u043F\u043E\u0445\u043E\u0436\u0435\u0433\u043E.` : "",
    !ctx.dishes?.length && ctx.avoidTitles.length ? `\u041D\u0435 \u043F\u043E\u0432\u0442\u043E\u0440\u044F\u0439 \u044D\u0442\u0438 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u044F: ${ctx.avoidTitles.join("; ")}.` : "",
    ctx.foodNotes ? `\u041F\u043E\u0436\u0435\u043B\u0430\u043D\u0438\u044F \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044F (\u0432\u0430\u0436\u043D\u043E \u0441\u043E\u0431\u043B\u044E\u0434\u0430\u0442\u044C): ${ctx.foodNotes}` : "",
    "\u0424\u043E\u0440\u043C\u0430\u0442 \u043E\u0442\u0432\u0435\u0442\u0430:",
    '{"recipes":[{"title":"\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435","summary":"1\u20132 \u043F\u0440\u0435\u0434\u043B\u043E\u0436\u0435\u043D\u0438\u044F","timeMinutes":30,"servings":2,"difficulty":"\u043B\u0435\u0433\u043A\u043E|\u0441\u0440\u0435\u0434\u043D\u0435|\u0441\u043B\u043E\u0436\u043D\u043E","kcalPerServing":450,"tags":["\u0443\u0436\u0438\u043D","\u043A\u0443\u0440\u0438\u0446\u0430"],"ingredients":[{"name":"\u041A\u0443\u0440\u0438\u043D\u043E\u0435 \u0444\u0438\u043B\u0435","amount":400,"unit":"\u0433","searchQuery":"\u043A\u0443\u0440\u0438\u043D\u043E\u0435 \u0444\u0438\u043B\u0435","optional":false}],"steps":["\u0428\u0430\u0433 1","\u0428\u0430\u0433 2"],"photoPrompt":"creamy chicken fillet pieces in white sauce over fluffy rice, sprinkled with dill"}]}',
    `\u0415\u0434\u0438\u043D\u0438\u0446\u044B unit \u2014 \u0442\u043E\u043B\u044C\u043A\u043E \u0438\u0437 \u0441\u043F\u0438\u0441\u043A\u0430: ${UNITS.join(", ")}. \u0414\u043B\u044F \xAB\u043F\u043E \u0432\u043A\u0443\u0441\u0443\xBB amount = null. searchQuery \u2014 \u043A\u0430\u043A \u0438\u0441\u043A\u0430\u0442\u044C \u043F\u0440\u043E\u0434\u0443\u043A\u0442 \u0432 \u043C\u0430\u0433\u0430\u0437\u0438\u043D\u0435 (1\u20133 \u0441\u043B\u043E\u0432\u0430, \u0431\u0435\u0437 \u0431\u0440\u0435\u043D\u0434\u043E\u0432).`,
    "\u0421\u043F\u0435\u0446\u0438\u0438 \u0438 \u0437\u0435\u043B\u0435\u043D\u044C \u0434\u043B\u044F \u043F\u043E\u0434\u0430\u0447\u0438 \u043F\u043E\u043C\u0435\u0447\u0430\u0439 optional: true. \u0412\u0441\u0435 \u0442\u0435\u043A\u0441\u0442\u044B \u043D\u0430 \u0440\u0443\u0441\u0441\u043A\u043E\u043C, \u043A\u0440\u043E\u043C\u0435 photoPrompt.",
    "photoPrompt \u2014 \u043D\u0430 \u0430\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u043E\u043C, 10\u201325 \u0441\u043B\u043E\u0432: \u043A\u0430\u043A \u0432\u044B\u0433\u043B\u044F\u0434\u0438\u0442 \u0433\u043E\u0442\u043E\u0432\u043E\u0435 \u0431\u043B\u044E\u0434\u043E \u043D\u0430 \u0442\u0430\u0440\u0435\u043B\u043A\u0435 (\u043E\u0441\u043D\u043E\u0432\u043D\u044B\u0435 \u043A\u043E\u043C\u043F\u043E\u043D\u0435\u043D\u0442\u044B, \u0446\u0432\u0435\u0442, \u043F\u043E\u0434\u0430\u0447\u0430), \u0431\u0435\u0437 \u0441\u043B\u043E\u0432 photo/camera."
  ];
  return { system, user: lines.filter(Boolean).join("\n") };
}
__name(buildPrompt, "buildPrompt");
var RECIPES_JSON_SCHEMA = {
  type: "object",
  properties: {
    recipes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          summary: { type: "string" },
          timeMinutes: { type: "integer" },
          servings: { type: "integer" },
          difficulty: { type: "string", enum: [...DIFFICULTIES] },
          kcalPerServing: { type: "integer" },
          tags: { type: "array", items: { type: "string" } },
          ingredients: {
            type: "array",
            minItems: MIN_INGREDIENTS,
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                amount: { type: ["number", "null"] },
                unit: { type: "string", enum: [...UNITS] },
                searchQuery: { type: "string" },
                optional: { type: "boolean" }
              },
              required: ["name", "amount", "unit", "searchQuery", "optional"]
            }
          },
          steps: { type: "array", minItems: 4, items: { type: "string" } },
          photoPrompt: { type: "string" }
        },
        required: ["title", "summary", "timeMinutes", "servings", "difficulty", "tags", "ingredients", "steps", "photoPrompt"]
      }
    }
  },
  required: ["recipes"]
};
function describeReply(res) {
  const reply = replyOf(res);
  const usage = isObj3(res) && isObj3(res["usage"]) ? res["usage"] : null;
  return {
    resType: Array.isArray(res) ? "array" : typeof res,
    keys: isObj3(res) ? Object.keys(res).slice(0, 8).join(",") : null,
    replyType: reply === null ? "null" : typeof reply,
    replyChars: typeof reply === "string" ? reply.length : isObj3(reply) ? JSON.stringify(reply).length : 0,
    head: typeof reply === "string" ? reply.slice(0, 160) : isObj3(reply) ? JSON.stringify(reply).slice(0, 160) : null,
    usage
  };
}
__name(describeReply, "describeReply");
async function generateRecipes(ai, model, ctx, maxTokens = 3500) {
  const { system, user } = buildPrompt(ctx);
  const res = await ai.run(model, {
    messages: [
      { role: "system", content: system },
      { role: "user", content: user }
    ],
    max_tokens: maxTokens,
    temperature: 0.7,
    ...JSON_MODE_MODELS.has(model) ? { response_format: { type: "json_schema", json_schema: RECIPES_JSON_SCHEMA } } : {}
  });
  return { ...parseRecipes(res), diag: describeReply(res) };
}
__name(generateRecipes, "generateRecipes");
async function generateForDishes(ai, models, ctx) {
  const dishes = ctx.dishes ?? [];
  const results = await Promise.all(
    dishes.map(async (dish) => {
      const one = { ...ctx, dishes: [dish], count: 1 };
      const tries = [];
      for (const model of models) {
        const t0 = Date.now();
        try {
          const out = await generateRecipes(ai, model, one, 2400);
          tries.push({ model, ms: Date.now() - t0, valid: out.recipes.length, reasons: out.reasons, usage: out.diag["usage"] });
          const r = out.recipes[0];
          if (r) return { recipe: r, model, tries };
        } catch (e) {
          tries.push({ model, ms: Date.now() - t0, error: e instanceof Error ? e.message.slice(0, 160) : "error" });
        }
      }
      return { recipe: null, model: null, tries };
    })
  );
  return results.map((r, i) => ({ dish: dishes[i].name, ...r }));
}
__name(generateForDishes, "generateForDishes");
var STAPLES = /^(соль|перец( черный| чёрный)?( молотый)?|вода|сахар|растительное масло|подсолнечное масло|масло растительное|специи|лавровый лист)$/i;
var isStaple = /* @__PURE__ */ __name((name) => STAPLES.test(name.trim()), "isStaple");
function parsePackage(label) {
  if (!label) return {};
  const m = /(\d+(?:[.,]\d+)?)\s*(кг|г|гр|мл|л|шт)/i.exec(label);
  if (!m) return {};
  const n = Number(m[1].replace(",", "."));
  const u = m[2].toLowerCase();
  if (!Number.isFinite(n) || n <= 0) return {};
  if (u === "\u043A\u0433") return { grams: Math.trunc(n * 1e3) };
  if (u === "\u0433" || u === "\u0433\u0440") return { grams: Math.trunc(n) };
  if (u === "\u043B") return { ml: Math.trunc(n * 1e3) };
  if (u === "\u043C\u043B") return { ml: Math.trunc(n) };
  return { pieces: Math.trunc(n) };
}
__name(parsePackage, "parsePackage");
var ceilDiv = /* @__PURE__ */ __name((a, b) => Math.trunc((a + b - 1) / b), "ceilDiv");
function purchaseQuantityMilli(ing, product) {
  const amount = ing.amount ?? 0;
  const grams = ing.unit === "\u0433" ? amount : ing.unit === "\u043A\u0433" ? amount * 1e3 : ing.unit === "\u0448\u0442" && product.isWeight ? amount * 200 : null;
  const ml = ing.unit === "\u043C\u043B" ? amount : ing.unit === "\u043B" ? amount * 1e3 : null;
  if (product.isWeight) {
    const g = grams ?? ml ?? 0;
    return g > 0 ? Math.max(100, ceilDiv(Math.trunc(g), 10) * 10) : Math.max(100, product.grossGrams ?? 500);
  }
  const pkg = parsePackage(product.packageLabel);
  const packGrams = pkg.grams ?? (product.grossGrams && !pkg.ml && !pkg.pieces ? product.grossGrams : void 0);
  let packs = 1;
  if (grams !== null && packGrams) packs = ceilDiv(Math.trunc(grams), packGrams);
  else if (ml !== null && pkg.ml) packs = ceilDiv(Math.trunc(ml), pkg.ml);
  else if (ing.unit === "\u0448\u0442") packs = pkg.pieces ? ceilDiv(Math.trunc(amount), pkg.pieces) : Math.max(1, Math.trunc(amount + 0.99));
  return Math.min(Math.max(1, packs), 20) * 1e3;
}
__name(purchaseQuantityMilli, "purchaseQuantityMilli");
var IMAGE_MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
var FALLBACK_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
function imagePrompt(r) {
  const what = r.photoPrompt ?? `a home-cooked dish called "${r.title}"`;
  return `Realistic photo of ${what}. Home-cooked, exactly as described, portion for two, served on a simple white plate on a kitchen table, natural window light, photographed from slightly above with a phone camera, true-to-life colors and textures, no extra dishes or ingredients that are not described. No text, no people, no hands.`.slice(0, 2e3);
}
__name(imagePrompt, "imagePrompt");
var PHOTO_SCHEMA = {
  type: "object",
  properties: { photoPrompt: { type: "string" } },
  required: ["photoPrompt"]
};
async function describeDishInEnglish(ai, r) {
  const res = await ai.run(DEFAULT_AI_MODEL, {
    messages: [
      { role: "system", content: "You describe dishes for a food photographer. Reply with one JSON object only." },
      {
        role: "user",
        content: `Dish (Russian): \xAB${r.title}\xBB. ${r.summary}
Ingredients: ${r.ingredientNames.join(", ")}.
Write photoPrompt: 15\u201330 English words describing exactly what the finished dish looks like on the plate \u2014 the dish type (e.g. fried eggs in a pan, chopped salad, soup in a bowl), the visible main ingredients, how they are cut and cooked, colours. Do not add ingredients that are not listed. Do not mention camera or photo.`
      }
    ],
    max_tokens: 200,
    temperature: 0.2,
    response_format: { type: "json_schema", json_schema: PHOTO_SCHEMA }
  });
  const json = extractJson(replyOf(res));
  return isObj3(json) ? clean(json["photoPrompt"], 400) : null;
}
__name(describeDishInEnglish, "describeDishInEnglish");
function mimeOfBase64(b64) {
  if (b64.startsWith("/9j/")) return "image/jpeg";
  if (b64.startsWith("iVBOR")) return "image/png";
  if (b64.startsWith("UklGR")) return "image/webp";
  return null;
}
__name(mimeOfBase64, "mimeOfBase64");
function imageOf(res) {
  let img = isObj3(res) ? res["image"] : null;
  if (typeof img === "string" && img.startsWith("data:")) img = img.slice(img.indexOf(",") + 1);
  const mime = typeof img === "string" ? mimeOfBase64(img) : null;
  if (typeof img !== "string" || !mime || img.length < 100 || img.length > 18e5 || !/^[A-Za-z0-9+/]+$/.test(img.slice(0, 200))) {
    const shape = res instanceof ReadableStream ? "stream" : isObj3(res) ? `keys=${Object.keys(res).join(",")}` : typeof res;
    throw new Error(`image_invalid(${shape}, ${typeof img === "string" ? `len=${img.length} head=${img.slice(0, 8)}` : typeof img})`);
  }
  return { b64: img, mime };
}
__name(imageOf, "imageOf");
async function generateDishImage(ai, prompt) {
  try {
    const form = new FormData();
    form.append("prompt", prompt);
    form.append("width", "768");
    form.append("height", "576");
    const encoded = new Response(form);
    const res = await ai.run(IMAGE_MODEL, { multipart: { body: encoded.body, contentType: encoded.headers.get("content-type") ?? "" } });
    return { ...imageOf(res), model: IMAGE_MODEL };
  } catch (e) {
    const note = `klein_failed: ${e instanceof Error ? e.message.slice(0, 160) : "error"}`;
    console.warn("image: klein failed, falling back", note);
    const res = await ai.run(FALLBACK_IMAGE_MODEL, { prompt, steps: 8 });
    return { ...imageOf(res), model: FALLBACK_IMAGE_MODEL, note };
  }
}
__name(generateDishImage, "generateDishImage");
function base64Bytes(b64) {
  const native = Uint8Array.fromBase64;
  if (native) return native(b64);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
__name(base64Bytes, "base64Bytes");

// src/promo.ts
var PROMO_CATEGORIES = [136, 144, 3, 183, 25, 2];
var STRONG_DISCOUNT_PERCENT = 20;
var SNAPSHOT_MAX_AGE_MS = 12 * 3600 * 1e3;
var SNAPSHOT_VERSION = 2;
var parseSnapshot = /* @__PURE__ */ __name((json) => {
  const v = JSON.parse(json);
  return typeof v === "object" && v !== null && !Array.isArray(v) && v.v === SNAPSHOT_VERSION ? v.items : null;
}, "parseSnapshot");
var PER_CATEGORY = 4;
var isOwnBrand = /* @__PURE__ */ __name((name) => /(^|[^А-ЯЁA-Z])ЛЕНТА([^А-ЯЁA-Z]|$)|365 ДНЕЙ/u.test(name), "isOwnBrand");
function shortName(name) {
  const head = name.split(/[,(]/)[0] ?? name;
  const words2 = head.split(/\s+/).filter((w) => w && !/^[A-ZА-ЯЁ0-9№."«»-]{2,}$/u.test(w) && !/\d/.test(w));
  return words2.slice(0, 3).join(" ") || head.trim().slice(0, 40);
}
__name(shortName, "shortName");
var NOT_AN_INGREDIENT = /пудинг|десерт|йогурт|сыр[оа]к|творожок|лапша быстр|buldak|doshirak|доширак|напиток|коктейл|мороженое|снек|чипс|конфет|шоколад|торт|пирожн|колбаск|сосиск|наггетс|котлет|пельмен|вареник|готов/i;
function selectPromos(byCategory) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const [categoryId, items] of byCategory) {
    const strong = items.filter((p) => p.inStock && (p.discountPercent ?? 0) >= STRONG_DISCOUNT_PERCENT && !NOT_AN_INGREDIENT.test(p.name)).sort((a, b) => (b.discountPercent ?? 0) - (a.discountPercent ?? 0));
    let taken = 0;
    for (const p of strong) {
      const s = shortName(p.name);
      const key = s.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ productId: p.id, name: p.name, shortName: s, discountPercent: p.discountPercent ?? 0, categoryId });
      if (++taken >= PER_CATEGORY) break;
    }
  }
  return out;
}
__name(selectPromos, "selectPromos");
async function currentPromos(c, storeId) {
  const db = c.env.DB;
  const snap = await db.prepare("SELECT fetched_at, items_json FROM promo_snapshots WHERE store_id = ?1").bind(storeId).first();
  const cached = snap ? parseSnapshot(snap.items_json) : null;
  if (snap && cached && Date.now() - new Date(snap.fetched_at).getTime() < SNAPSHOT_MAX_AGE_MS) return cached;
  const results = await Promise.allSettled(PROMO_CATEGORIES.map((categoryId) => fetchItems(storeId, { categoryId, offset: 0, limit: 100 })));
  const byCategory = /* @__PURE__ */ new Map();
  results.forEach((r, i) => {
    if (r.status === "fulfilled") byCategory.set(PROMO_CATEGORIES[i], r.value.items);
  });
  if (byCategory.size === 0) return cached ?? [];
  const promos = selectPromos(byCategory).slice(0, 40);
  const json = JSON.stringify({ v: SNAPSHOT_VERSION, items: promos });
  await db.prepare(
    `INSERT INTO promo_snapshots (store_id, fetched_at, items_json) VALUES (?1, ?2, ?3)
       ON CONFLICT(store_id) DO UPDATE SET fetched_at = excluded.fetched_at, items_json = excluded.items_json`
  ).bind(storeId, nowIso(), json).run();
  return promos;
}
__name(currentPromos, "currentPromos");

// src/dishes.ts
var DISHES = [
  // Soups — always on the stove
  { name: "\u0411\u043E\u0440\u0449 \u0441 \u0433\u043E\u0432\u044F\u0434\u0438\u043D\u043E\u0439", kind: "soup", keys: ["\u0433\u043E\u0432\u044F\u0434", "\u0441\u0432\u0435\u043A\u043B", "\u043A\u0430\u043F\u0443\u0441\u0442"] },
  { name: "\u0429\u0438 \u0438\u0437 \u0441\u0432\u0435\u0436\u0435\u0439 \u043A\u0430\u043F\u0443\u0441\u0442\u044B", kind: "soup", keys: ["\u043A\u0430\u043F\u0443\u0441\u0442", "\u0433\u043E\u0432\u044F\u0434", "\u0441\u0432\u0438\u043D"] },
  { name: "\u041A\u0443\u0440\u0438\u043D\u044B\u0439 \u0441\u0443\u043F \u0441 \u0434\u043E\u043C\u0430\u0448\u043D\u0435\u0439 \u043B\u0430\u043F\u0448\u043E\u0439", kind: "soup", keys: ["\u043A\u0443\u0440", "\u043B\u0430\u043F\u0448"] },
  { name: "\u0413\u043E\u0440\u043E\u0445\u043E\u0432\u044B\u0439 \u0441\u0443\u043F \u0441 \u043A\u043E\u043F\u0447\u0451\u043D\u043E\u0441\u0442\u044F\u043C\u0438", kind: "soup", keys: ["\u0433\u043E\u0440\u043E\u0445", "\u043A\u043E\u043F\u0447", "\u0440\u0435\u0431\u0440"] },
  { name: "\u0421\u043E\u043B\u044F\u043D\u043A\u0430 \u0441\u0431\u043E\u0440\u043D\u0430\u044F \u043C\u044F\u0441\u043D\u0430\u044F", kind: "soup", keys: ["\u043A\u043E\u043B\u0431\u0430\u0441", "\u0432\u0435\u0442\u0447\u0438\u043D", "\u043E\u0433\u0443\u0440", "\u043E\u043B\u0438\u0432"] },
  { name: "\u0423\u0445\u0430 \u0438\u0437 \u0444\u043E\u0440\u0435\u043B\u0438", kind: "soup", keys: ["\u0444\u043E\u0440\u0435\u043B", "\u0440\u044B\u0431"] },
  { name: "\u0420\u0430\u0441\u0441\u043E\u043B\u044C\u043D\u0438\u043A \u0441 \u043F\u0435\u0440\u043B\u043E\u0432\u043A\u043E\u0439", kind: "soup", keys: ["\u043F\u0435\u0440\u043B\u043E\u0432", "\u043E\u0433\u0443\u0440", "\u0433\u043E\u0432\u044F\u0434"] },
  { name: "\u0421\u0443\u043F-\u043F\u044E\u0440\u0435 \u0438\u0437 \u0442\u044B\u043A\u0432\u044B", kind: "soup", keys: ["\u0442\u044B\u043A\u0432", "\u0441\u043B\u0438\u0432\u043A"] },
  { name: "\u0413\u0440\u0438\u0431\u043D\u043E\u0439 \u0441\u0443\u043F \u0441 \u0448\u0430\u043C\u043F\u0438\u043D\u044C\u043E\u043D\u0430\u043C\u0438", kind: "soup", keys: ["\u0448\u0430\u043C\u043F\u0438\u043D", "\u0433\u0440\u0438\u0431"] },
  { name: "\u0421\u0443\u043F \u0441 \u0444\u0440\u0438\u043A\u0430\u0434\u0435\u043B\u044C\u043A\u0430\u043C\u0438", kind: "soup", keys: ["\u0444\u0430\u0440\u0448"] },
  { name: "\u0421\u044B\u0440\u043D\u044B\u0439 \u0441\u0443\u043F \u0441 \u043A\u0443\u0440\u0438\u0446\u0435\u0439", kind: "soup", keys: ["\u0441\u044B\u0440", "\u043A\u0443\u0440"] },
  { name: "\u0425\u0430\u0440\u0447\u043E", kind: "soup", keys: ["\u0433\u043E\u0432\u044F\u0434", "\u0440\u0438\u0441"] },
  { name: "\u0421\u0443\u043F-\u043F\u044E\u0440\u0435 \u0438\u0437 \u0431\u0440\u043E\u043A\u043A\u043E\u043B\u0438", kind: "soup", keys: ["\u0431\u0440\u043E\u043A\u043A\u043E\u043B\u0438", "\u0441\u043B\u0438\u0432\u043A"] },
  { name: "\u041E\u043A\u0440\u043E\u0448\u043A\u0430 \u043D\u0430 \u043A\u0435\u0444\u0438\u0440\u0435", kind: "soup", keys: ["\u043A\u0435\u0444\u0438\u0440", "\u043A\u043E\u043B\u0431\u0430\u0441", "\u043E\u0433\u0443\u0440"] },
  { name: "\u0421\u0443\u043F \u0438\u0437 \u043A\u0440\u0430\u0441\u043D\u043E\u0439 \u0447\u0435\u0447\u0435\u0432\u0438\u0446\u044B", kind: "soup", keys: ["\u0447\u0435\u0447\u0435\u0432\u0438\u0446"] },
  // Mains
  { name: "\u041A\u043E\u0442\u043B\u0435\u0442\u044B \u043F\u043E-\u0434\u043E\u043C\u0430\u0448\u043D\u0435\u043C\u0443 \u0441 \u043A\u0430\u0440\u0442\u043E\u0444\u0435\u043B\u044C\u043D\u044B\u043C \u043F\u044E\u0440\u0435", kind: "main", keys: ["\u0444\u0430\u0440\u0448", "\u043A\u0430\u0440\u0442\u043E\u0444"] },
  { name: "\u041C\u0430\u043A\u0430\u0440\u043E\u043D\u044B \u043F\u043E-\u0444\u043B\u043E\u0442\u0441\u043A\u0438", kind: "main", keys: ["\u0444\u0430\u0440\u0448", "\u043C\u0430\u043A\u0430\u0440\u043E\u043D"] },
  { name: "\u0422\u0435\u0444\u0442\u0435\u043B\u0438 \u0432 \u0442\u043E\u043C\u0430\u0442\u043D\u043E\u043C \u0441\u043E\u0443\u0441\u0435", kind: "main", keys: ["\u0444\u0430\u0440\u0448", "\u0440\u0438\u0441", "\u0442\u043E\u043C\u0430\u0442"] },
  { name: "\u0413\u043E\u043B\u0443\u0431\u0446\u044B", kind: "main", keys: ["\u0444\u0430\u0440\u0448", "\u043A\u0430\u043F\u0443\u0441\u0442", "\u0440\u0438\u0441"] },
  { name: "\u041F\u0435\u0440\u0446\u044B, \u0444\u0430\u0440\u0448\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435 \u043C\u044F\u0441\u043E\u043C \u0438 \u0440\u0438\u0441\u043E\u043C", kind: "main", keys: ["\u043F\u0435\u0440\u0435\u0446", "\u0444\u0430\u0440\u0448", "\u0440\u0438\u0441"] },
  { name: "\u041F\u043B\u043E\u0432 \u0441 \u043A\u0443\u0440\u0438\u0446\u0435\u0439", kind: "main", keys: ["\u043A\u0443\u0440", "\u0440\u0438\u0441", "\u043C\u043E\u0440\u043A\u043E\u0432"] },
  { name: "\u041F\u043B\u043E\u0432 \u0441\u043E \u0441\u0432\u0438\u043D\u0438\u043D\u043E\u0439", kind: "main", keys: ["\u0441\u0432\u0438\u043D", "\u0448\u0435\u044F", "\u0440\u0438\u0441"] },
  { name: "\u0413\u0443\u043B\u044F\u0448 \u0438\u0437 \u0433\u043E\u0432\u044F\u0434\u0438\u043D\u044B", kind: "main", keys: ["\u0433\u043E\u0432\u044F\u0434"] },
  { name: "\u0411\u0435\u0444\u0441\u0442\u0440\u043E\u0433\u0430\u043D\u043E\u0432 \u0441 \u0433\u0440\u0435\u0447\u043A\u043E\u0439", kind: "main", keys: ["\u0433\u043E\u0432\u044F\u0434", "\u0433\u0440\u0435\u0447\u043A", "\u0441\u043C\u0435\u0442\u0430\u043D"] },
  { name: "\u0413\u0440\u0435\u0447\u043A\u0430 \u043F\u043E-\u043A\u0443\u043F\u0435\u0447\u0435\u0441\u043A\u0438", kind: "main", keys: ["\u0433\u0440\u0435\u0447\u043A", "\u0441\u0432\u0438\u043D", "\u0444\u0430\u0440\u0448"] },
  { name: "\u0421\u0432\u0438\u043D\u0438\u043D\u0430, \u0437\u0430\u043F\u0435\u0447\u0451\u043D\u043D\u0430\u044F \u0441 \u043A\u0430\u0440\u0442\u043E\u0444\u0435\u043B\u0435\u043C", kind: "main", keys: ["\u0441\u0432\u0438\u043D", "\u0448\u0435\u044F", "\u043A\u0430\u0440\u0442\u043E\u0444"], airfryer: true },
  { name: "\u041A\u0443\u0440\u0438\u0446\u0430, \u0437\u0430\u043F\u0435\u0447\u0451\u043D\u043D\u0430\u044F \u0441 \u043A\u0430\u0440\u0442\u043E\u0444\u0435\u043B\u0435\u043C", kind: "main", keys: ["\u043A\u0443\u0440", "\u0431\u0435\u0434\u0440", "\u043A\u0430\u0440\u0442\u043E\u0444"], airfryer: true },
  { name: "\u041A\u0443\u0440\u0438\u043D\u044B\u0435 \u0431\u0451\u0434\u0440\u0430 \u0432 \u0434\u0443\u0445\u043E\u0432\u043A\u0435 \u0441 \u043E\u0432\u043E\u0449\u0430\u043C\u0438", kind: "main", keys: ["\u0431\u0435\u0434\u0440", "\u043A\u0443\u0440"], airfryer: true },
  { name: "\u041A\u0443\u0440\u0438\u043D\u044B\u0435 \u043A\u0440\u044B\u043B\u044B\u0448\u043A\u0438 \u0432 \u043C\u0435\u0434\u043E\u0432\u043E-\u0441\u043E\u0435\u0432\u043E\u043C \u0441\u043E\u0443\u0441\u0435", kind: "main", keys: ["\u043A\u0440\u044B\u043B"], airfryer: true },
  { name: "\u041A\u0443\u0440\u0438\u043D\u043E\u0435 \u0444\u0438\u043B\u0435 \u0432 \u0441\u043B\u0438\u0432\u043E\u0447\u043D\u043E\u043C \u0441\u043E\u0443\u0441\u0435", kind: "main", keys: ["\u0444\u0438\u043B\u0435", "\u043A\u0443\u0440", "\u0441\u043B\u0438\u0432\u043A"] },
  { name: "\u041C\u044F\u0441\u043E \u043F\u043E-\u0444\u0440\u0430\u043D\u0446\u0443\u0437\u0441\u043A\u0438", kind: "main", keys: ["\u0441\u0432\u0438\u043D", "\u0441\u044B\u0440", "\u043A\u0430\u0440\u0442\u043E\u0444"], airfryer: true },
  { name: "\u0416\u0430\u0440\u043A\u043E\u0435 \u043F\u043E-\u0434\u043E\u043C\u0430\u0448\u043D\u0435\u043C\u0443", kind: "main", keys: ["\u0441\u0432\u0438\u043D", "\u0433\u043E\u0432\u044F\u0434", "\u043A\u0430\u0440\u0442\u043E\u0444"] },
  { name: "\u0420\u0430\u0433\u0443 \u0438\u0437 \u043E\u0432\u043E\u0449\u0435\u0439 \u0441 \u043A\u0443\u0440\u0438\u0446\u0435\u0439", kind: "main", keys: ["\u043A\u0430\u0431\u0430\u0447", "\u043A\u0443\u0440", "\u0431\u0430\u043A\u043B\u0430\u0436"] },
  { name: "\u041F\u0430\u0441\u0442\u0430 \u043A\u0430\u0440\u0431\u043E\u043D\u0430\u0440\u0430", kind: "main", keys: ["\u0441\u043F\u0430\u0433\u0435\u0442", "\u0431\u0435\u043A\u043E\u043D", "\u0441\u043B\u0438\u0432\u043A"] },
  { name: "\u041F\u0430\u0441\u0442\u0430 \u0431\u043E\u043B\u043E\u043D\u044C\u0435\u0437\u0435", kind: "main", keys: ["\u0444\u0430\u0440\u0448", "\u0441\u043F\u0430\u0433\u0435\u0442", "\u0442\u043E\u043C\u0430\u0442"] },
  { name: "\u041B\u0430\u0437\u0430\u043D\u044C\u044F \u0441 \u043C\u044F\u0441\u043D\u044B\u043C \u0441\u043E\u0443\u0441\u043E\u043C", kind: "main", keys: ["\u0444\u0430\u0440\u0448", "\u043B\u0430\u0437\u0430\u043D\u044C", "\u0441\u044B\u0440"] },
  { name: "\u0417\u0430\u043F\u0435\u0447\u0451\u043D\u043D\u0430\u044F \u0444\u043E\u0440\u0435\u043B\u044C \u0441 \u043B\u0438\u043C\u043E\u043D\u043E\u043C", kind: "main", keys: ["\u0444\u043E\u0440\u0435\u043B", "\u0440\u044B\u0431"], airfryer: true },
  { name: "\u041C\u0438\u043D\u0442\u0430\u0439, \u0442\u0443\u0448\u0451\u043D\u043D\u044B\u0439 \u0441 \u043C\u043E\u0440\u043A\u043E\u0432\u044C\u044E \u0438 \u043B\u0443\u043A\u043E\u043C", kind: "main", keys: ["\u043C\u0438\u043D\u0442\u0430", "\u0440\u044B\u0431"] },
  { name: "\u0420\u044B\u0431\u043D\u044B\u0435 \u043A\u043E\u0442\u043B\u0435\u0442\u044B", kind: "main", keys: ["\u0440\u044B\u0431", "\u0442\u0440\u0435\u0441\u043A", "\u043C\u0438\u043D\u0442\u0430"] },
  { name: "\u0421\u043A\u0443\u043C\u0431\u0440\u0438\u044F, \u0437\u0430\u043F\u0435\u0447\u0451\u043D\u043D\u0430\u044F \u0432 \u0434\u0443\u0445\u043E\u0432\u043A\u0435", kind: "main", keys: ["\u0441\u043A\u0443\u043C\u0431\u0440"], airfryer: true },
  { name: "\u0421\u0432\u0438\u043D\u044B\u0435 \u043E\u0442\u0431\u0438\u0432\u043D\u044B\u0435 \u0432 \u043A\u043B\u044F\u0440\u0435", kind: "main", keys: ["\u0441\u0432\u0438\u043D", "\u043A\u0430\u0440\u0431\u043E\u043D\u0430\u0434", "\u043A\u043E\u0440\u0435\u0439"] },
  { name: "\u0428\u0430\u0448\u043B\u044B\u043A \u0438\u0437 \u0441\u0432\u0438\u043D\u043E\u0439 \u0448\u0435\u0438 \u0432 \u0434\u0443\u0445\u043E\u0432\u043A\u0435", kind: "main", keys: ["\u0448\u0435\u044F", "\u0441\u0432\u0438\u043D"], airfryer: true },
  { name: "\u0422\u0443\u0448\u0451\u043D\u0430\u044F \u043A\u0430\u043F\u0443\u0441\u0442\u0430 \u0441 \u0441\u043E\u0441\u0438\u0441\u043A\u0430\u043C\u0438", kind: "main", keys: ["\u043A\u0430\u043F\u0443\u0441\u0442", "\u0441\u043E\u0441\u0438\u0441\u043A"] },
  { name: "\u041B\u0435\u043D\u0438\u0432\u044B\u0435 \u0433\u043E\u043B\u0443\u0431\u0446\u044B", kind: "main", keys: ["\u0444\u0430\u0440\u0448", "\u043A\u0430\u043F\u0443\u0441\u0442", "\u0440\u0438\u0441"] },
  { name: "\u041A\u0443\u0440\u0438\u0446\u0430 \u0442\u0435\u0440\u0438\u044F\u043A\u0438 \u0441 \u0440\u0438\u0441\u043E\u043C", kind: "main", keys: ["\u043A\u0443\u0440", "\u0440\u0438\u0441"] },
  { name: "\u0427\u0430\u0445\u043E\u0445\u0431\u0438\u043B\u0438 \u0438\u0437 \u043A\u0443\u0440\u0438\u0446\u044B", kind: "main", keys: ["\u043A\u0443\u0440", "\u0442\u043E\u043C\u0430\u0442"] },
  { name: "\u0425\u0430\u0447\u0430\u043F\u0443\u0440\u0438 \u043F\u043E-\u0430\u0434\u0436\u0430\u0440\u0441\u043A\u0438", kind: "main", keys: ["\u0441\u044B\u0440", "\u044F\u0439\u0446"], airfryer: true },
  { name: "\u041F\u0435\u043B\u044C\u043C\u0435\u043D\u0438 \u0434\u043E\u043C\u0430\u0448\u043D\u0438\u0435", kind: "main", keys: ["\u0444\u0430\u0440\u0448", "\u043C\u0443\u043A"] },
  { name: "\u0424\u0430\u0440\u0448\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435 \u0448\u0430\u043C\u043F\u0438\u043D\u044C\u043E\u043D\u044B", kind: "main", keys: ["\u0448\u0430\u043C\u043F\u0438\u043D", "\u0441\u044B\u0440"], airfryer: true },
  { name: "\u0417\u0440\u0430\u0437\u044B \u043A\u0430\u0440\u0442\u043E\u0444\u0435\u043B\u044C\u043D\u044B\u0435 \u0441 \u043C\u044F\u0441\u043E\u043C", kind: "main", keys: ["\u043A\u0430\u0440\u0442\u043E\u0444", "\u0444\u0430\u0440\u0448"] },
  // Salads
  { name: "\u0421\u0430\u043B\u0430\u0442 \xAB\u0426\u0435\u0437\u0430\u0440\u044C\xBB \u0441 \u043A\u0443\u0440\u0438\u0446\u0435\u0439", kind: "salad", keys: ["\u043A\u0443\u0440", "\u0441\u0430\u043B\u0430\u0442", "\u043F\u0430\u0440\u043C\u0435\u0437\u0430\u043D"] },
  { name: "\u0421\u0430\u043B\u0430\u0442 \xAB\u041E\u043B\u0438\u0432\u044C\u0435\xBB", kind: "salad", keys: ["\u043A\u043E\u043B\u0431\u0430\u0441", "\u0433\u043E\u0440\u043E\u0448", "\u043A\u0430\u0440\u0442\u043E\u0444"] },
  { name: "\u0412\u0438\u043D\u0435\u0433\u0440\u0435\u0442", kind: "salad", keys: ["\u0441\u0432\u0435\u043A\u043B", "\u043E\u0433\u0443\u0440", "\u043A\u0430\u043F\u0443\u0441\u0442"] },
  { name: "\u0413\u0440\u0435\u0447\u0435\u0441\u043A\u0438\u0439 \u0441\u0430\u043B\u0430\u0442", kind: "salad", keys: ["\u0444\u0435\u0442", "\u0431\u0440\u044B\u043D\u0437", "\u043E\u0433\u0443\u0440", "\u0442\u043E\u043C\u0430\u0442"] },
  { name: "\u0421\u0435\u043B\u044C\u0434\u044C \u043F\u043E\u0434 \u0448\u0443\u0431\u043E\u0439", kind: "salad", keys: ["\u0441\u0435\u043B\u044C\u0434", "\u0441\u0432\u0435\u043A\u043B"] },
  { name: "\u0421\u0430\u043B\u0430\u0442 \xAB\u041C\u0438\u043C\u043E\u0437\u0430\xBB", kind: "salad", keys: ["\u043A\u043E\u043D\u0441\u0435\u0440\u0432", "\u0441\u0430\u0439\u0440", "\u0433\u043E\u0440\u0431\u0443\u0448"] },
  { name: "\u041A\u0440\u0430\u0431\u043E\u0432\u044B\u0439 \u0441\u0430\u043B\u0430\u0442", kind: "salad", keys: ["\u043A\u0440\u0430\u0431", "\u043A\u0443\u043A\u0443\u0440\u0443\u0437"] },
  { name: "\u0421\u0430\u043B\u0430\u0442 \u0438\u0437 \u0441\u0432\u0435\u0436\u0438\u0445 \u043E\u0432\u043E\u0449\u0435\u0439 \u0441\u043E \u0441\u043C\u0435\u0442\u0430\u043D\u043E\u0439", kind: "salad", keys: ["\u043E\u0433\u0443\u0440", "\u0442\u043E\u043C\u0430\u0442", "\u0441\u043C\u0435\u0442\u0430\u043D"] },
  { name: "\u0421\u0430\u043B\u0430\u0442 \u0438\u0437 \u0441\u0432\u0451\u043A\u043B\u044B \u0441 \u0447\u0435\u0441\u043D\u043E\u043A\u043E\u043C \u0438 \u0441\u044B\u0440\u043E\u043C", kind: "salad", keys: ["\u0441\u0432\u0435\u043A\u043B", "\u0441\u044B\u0440"] },
  { name: "\u0421\u0430\u043B\u0430\u0442 \u0441 \u0442\u0443\u043D\u0446\u043E\u043C \u0438 \u044F\u0439\u0446\u043E\u043C", kind: "salad", keys: ["\u0442\u0443\u043D\u0435\u0446", "\u044F\u0439\u0446"] },
  { name: "\u0421\u0430\u043B\u0430\u0442 \xAB\u041A\u0430\u043F\u0440\u0435\u0437\u0435\xBB", kind: "salad", keys: ["\u043C\u043E\u0446\u0430\u0440\u0435\u043B", "\u0442\u043E\u043C\u0430\u0442"] },
  // Breakfasts
  { name: "\u0421\u044B\u0440\u043D\u0438\u043A\u0438 \u0441\u043E \u0441\u043C\u0435\u0442\u0430\u043D\u043E\u0439", kind: "breakfast", keys: ["\u0442\u0432\u043E\u0440\u043E\u0433", "\u0441\u043C\u0435\u0442\u0430\u043D"], airfryer: true },
  { name: "\u041E\u043C\u043B\u0435\u0442 \u0441 \u043F\u043E\u043C\u0438\u0434\u043E\u0440\u0430\u043C\u0438 \u0438 \u0441\u044B\u0440\u043E\u043C", kind: "breakfast", keys: ["\u044F\u0439\u0446", "\u0441\u044B\u0440", "\u0442\u043E\u043C\u0430\u0442"] },
  { name: "\u041E\u0432\u0441\u044F\u043D\u0430\u044F \u043A\u0430\u0448\u0430 \u0441 \u044F\u0431\u043B\u043E\u043A\u043E\u043C \u0438 \u043A\u043E\u0440\u0438\u0446\u0435\u0439", kind: "breakfast", keys: ["\u043E\u0432\u0441\u044F\u043D", "\u044F\u0431\u043B\u043E\u043A"] },
  { name: "\u0411\u043B\u0438\u043D\u044B \u043D\u0430 \u043C\u043E\u043B\u043E\u043A\u0435", kind: "breakfast", keys: ["\u043C\u043E\u043B\u043E\u043A", "\u043C\u0443\u043A", "\u044F\u0439\u0446"] },
  { name: "\u041E\u043B\u0430\u0434\u044C\u0438 \u043D\u0430 \u043A\u0435\u0444\u0438\u0440\u0435", kind: "breakfast", keys: ["\u043A\u0435\u0444\u0438\u0440", "\u043C\u0443\u043A"] },
  { name: "\u0422\u0432\u043E\u0440\u043E\u0436\u043D\u0430\u044F \u0437\u0430\u043F\u0435\u043A\u0430\u043D\u043A\u0430", kind: "breakfast", keys: ["\u0442\u0432\u043E\u0440\u043E\u0433"], airfryer: true },
  { name: "\u0428\u0430\u043A\u0448\u0443\u043A\u0430", kind: "breakfast", keys: ["\u044F\u0439\u0446", "\u0442\u043E\u043C\u0430\u0442", "\u043F\u0435\u0440\u0435\u0446"] },
  { name: "\u0420\u0438\u0441\u043E\u0432\u0430\u044F \u043A\u0430\u0448\u0430 \u043D\u0430 \u043C\u043E\u043B\u043E\u043A\u0435", kind: "breakfast", keys: ["\u0440\u0438\u0441", "\u043C\u043E\u043B\u043E\u043A"] },
  { name: "\u0413\u0440\u0435\u043D\u043A\u0438 \u0441 \u044F\u0439\u0446\u043E\u043C \u0438 \u0441\u044B\u0440\u043E\u043C", kind: "breakfast", keys: ["\u0445\u043B\u0435\u0431", "\u0431\u0430\u0442\u043E\u043D", "\u044F\u0439\u0446"] },
  { name: "\u042F\u0438\u0447\u043D\u0438\u0446\u0430 \u0441 \u0431\u0435\u043A\u043E\u043D\u043E\u043C \u0438 \u043F\u043E\u043C\u0438\u0434\u043E\u0440\u0430\u043C\u0438", kind: "breakfast", keys: ["\u0431\u0435\u043A\u043E\u043D", "\u044F\u0439\u0446"] },
  // Sides
  { name: "\u041A\u0430\u0440\u0442\u043E\u0444\u0435\u043B\u044C \u043F\u043E-\u0434\u0435\u0440\u0435\u0432\u0435\u043D\u0441\u043A\u0438", kind: "side", keys: ["\u043A\u0430\u0440\u0442\u043E\u0444"], airfryer: true },
  { name: "\u0414\u0440\u0430\u043D\u0438\u043A\u0438", kind: "side", keys: ["\u043A\u0430\u0440\u0442\u043E\u0444"] },
  { name: "\u041E\u0432\u043E\u0449\u0438, \u0437\u0430\u043F\u0435\u0447\u0451\u043D\u043D\u044B\u0435 \u0432 \u0434\u0443\u0445\u043E\u0432\u043A\u0435", kind: "side", keys: ["\u043A\u0430\u0431\u0430\u0447", "\u043F\u0435\u0440\u0435\u0446", "\u0431\u0430\u043A\u043B\u0430\u0436"], airfryer: true },
  { name: "\u0413\u0440\u0435\u0447\u043A\u0430 \u0441 \u0433\u0440\u0438\u0431\u0430\u043C\u0438 \u0438 \u043B\u0443\u043A\u043E\u043C", kind: "side", keys: ["\u0433\u0440\u0435\u0447\u043A", "\u0448\u0430\u043C\u043F\u0438\u043D", "\u0433\u0440\u0438\u0431"] },
  { name: "\u0411\u0440\u043E\u043A\u043A\u043E\u043B\u0438 \u0441 \u0447\u0435\u0441\u043D\u043E\u043A\u043E\u043C", kind: "side", keys: ["\u0431\u0440\u043E\u043A\u043A\u043E\u043B\u0438"] }
];
var norm = /* @__PURE__ */ __name((s) => s.toLowerCase().replace(/ё/g, "\u0435").replace(/[«»"]/g, ""), "norm");
function sameDish(dishName, title) {
  const t = norm(title);
  const has = /* @__PURE__ */ __name((w) => t.includes(w.slice(0, Math.max(4, w.length - 2))), "has");
  const ws = norm(dishName).split(/[^a-zа-я]+/).filter((w) => w.length >= 4);
  if (ws.length === 0) return false;
  const [head, ...rest] = ws;
  return has(head) && (rest.length === 0 || rest.some(has));
}
__name(sameDish, "sameDish");
function pickDishes(input, count = 3) {
  const blocked = [...input.recent, ...input.disliked];
  const available = DISHES.filter((d) => !blocked.some((t) => sameDish(d.name, t) && norm(t).startsWith(norm(d.name).slice(0, 6))));
  const promoText = norm(input.promos.join(" "));
  const onPromo = /* @__PURE__ */ __name((d) => d.keys.some((k) => promoText.includes(k)), "onPromo");
  const pick = /* @__PURE__ */ __name((pool) => pool.length ? pool[Math.min(pool.length - 1, Math.floor(input.random() * pool.length))] : null, "pick");
  const taken = [];
  const free = /* @__PURE__ */ __name((d) => !taken.includes(d), "free");
  const slots = [
    (d) => d.kind === "main",
    (d) => d.kind === "soup" || d.kind === "salad",
    (d) => d.kind === "breakfast" || d.kind === "side" || d.kind === "main"
  ];
  for (let i = 0; i < count; i++) {
    const slot = slots[i % slots.length];
    const pool = available.filter((d2) => slot(d2) && free(d2));
    const promoPool = pool.filter(onPromo);
    const d = (i === 0 && promoPool.length ? pick(promoPool) : null) ?? pick(pool) ?? pick(available.filter(free));
    if (d) taken.push(d);
  }
  return taken;
}
__name(pickDishes, "pickDishes");

// src/recipes.ts
var AI_DAILY_CALL_LIMIT = 15;
var RECIPES_PER_CALL = 3;
var AI_DAILY_IMAGE_LIMIT = 30;
var IMAGE_STYLE_VERSION = 2;
var MAX_PENDING = 9;
var MAX_RESOLVE = 12;
var dishProvider = {
  pick(input) {
    return pickDishes(input, RECIPES_PER_CALL);
  }
};
var aiProvider = {
  get(c) {
    return c.env.AI;
  }
};
var RECIPE_COLS = `id, created_at, source, title, summary, time_minutes, servings, difficulty, kcal_per_serving,
  tags_json, ingredients_json, steps_json, status, in_plan, rating, photo_prompt,
  EXISTS (SELECT 1 FROM recipe_images ri WHERE ri.recipe_id = recipes.id AND ri.style_version = ${IMAGE_STYLE_VERSION}) AS has_photo,
  (SELECT p.image_url FROM recipe_products rp JOIN products p ON p.product_id = rp.product_id
    WHERE rp.recipe_id = recipes.id AND p.image_url IS NOT NULL ORDER BY rp.ingredient_idx LIMIT 1) AS cover_url`;
function cardOf(r) {
  const ingredients = JSON.parse(r.ingredients_json);
  return {
    id: r.id,
    createdAt: r.created_at,
    title: r.title,
    summary: r.summary,
    timeMinutes: r.time_minutes,
    servings: r.servings,
    difficulty: r.difficulty,
    kcalPerServing: r.kcal_per_serving,
    tags: JSON.parse(r.tags_json),
    status: r.status,
    inPlan: r.in_plan === 1,
    rating: r.rating,
    ingredientNames: ingredients.map((i) => i.name),
    coverImageUrl: r.cover_url,
    /** Generated dish photo; the endpoint creates it on first request (daily cap), 404 → use coverImageUrl. */
    photoUrl: `/api/v1/recipes/${r.id}/image?v=${IMAGE_STYLE_VERSION}`,
    hasPhoto: r.has_photo === 1,
    model: r.source
  };
}
__name(cardOf, "cardOf");
var RECIPE_ID_RE = /^\d{1,12}$/;
async function loadRecipe(c, userId, idText) {
  if (!RECIPE_ID_RE.test(idText)) return null;
  return c.env.DB.prepare(`SELECT ${RECIPE_COLS} FROM recipes WHERE id = ?1 AND user_id = ?2`).bind(Number(idText), userId).first();
}
__name(loadRecipe, "loadRecipe");
async function storeOf2(c, userId) {
  const row = await c.env.DB.prepare("SELECT lenta_store_id FROM users WHERE id = ?1").bind(userId).first();
  return row?.lenta_store_id ?? 10;
}
__name(storeOf2, "storeOf");
var stem = /* @__PURE__ */ __name((w) => w.toLowerCase().replace(/ё/g, "\u0435").slice(0, Math.max(3, Math.min(5, w.length - 1))), "stem");
var words = /* @__PURE__ */ __name((s) => s.toLowerCase().replace(/ё/g, "\u0435").split(/[^a-zа-я0-9]+/).filter((w) => w.length >= 3), "words");
function pickProduct(query, items) {
  const stems = words(query).map(stem);
  if (stems.length === 0) return null;
  let best = null;
  let bestScore = 0;
  for (const p of items) {
    if (!p.inStock) continue;
    const name = p.name.toLowerCase().replace(/ё/g, "\u0435");
    const relevance = stems.filter((s) => name.includes(s)).length;
    if (relevance === 0) continue;
    const score = relevance * 100 + (isOwnBrand(p.name) ? 10 : 0) + Math.trunc(Math.min(p.discountPercent ?? 0, 50) / 10);
    if (score > bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}
__name(pickProduct, "pickProduct");
var needsProduct = /* @__PURE__ */ __name((i) => i.unit !== "\u043F\u043E \u0432\u043A\u0443\u0441\u0443" && !isStaple(i.name), "needsProduct");
async function resolveIngredients(c, userId, recipeId, ingredients, limit = MAX_RESOLVE) {
  const db = c.env.DB;
  const done = new Set(
    (await db.prepare("SELECT ingredient_idx FROM recipe_products WHERE recipe_id = ?1").bind(recipeId).all()).results.map(
      (r) => r.ingredient_idx
    )
  );
  const todo = ingredients.map((ing, idx) => ({ ing, idx })).filter(({ ing, idx }) => needsProduct(ing) && !done.has(idx)).slice(0, Math.max(0, limit));
  if (todo.length === 0) return 0;
  const storeId = await storeOf2(c, userId);
  const results = await Promise.allSettled(todo.map(({ ing }) => fetchItems(storeId, { query: ing.searchQuery, offset: 0, limit: 8 })));
  const now = nowIso();
  const stmts = [];
  results.forEach((r, k) => {
    if (r.status !== "fulfilled") return;
    const { ing, idx } = todo[k];
    const p = pickProduct(ing.searchQuery, r.value.items) ?? pickProduct(ing.name, r.value.items);
    if (p) stmts.push(...productStatements(c, p, storeId, now));
    stmts.push(
      db.prepare(
        `INSERT INTO recipe_products (recipe_id, ingredient_idx, product_id, quantity_milli, resolved_at) VALUES (?1, ?2, ?3, ?4, ?5)
           ON CONFLICT(recipe_id, ingredient_idx) DO UPDATE SET product_id = excluded.product_id,
             quantity_milli = excluded.quantity_milli, resolved_at = excluded.resolved_at`
      ).bind(recipeId, idx, p?.id ?? null, p ? purchaseQuantityMilli(ing, p) : null, now)
    );
  });
  if (stmts.length > 0) await db.batch(stmts);
  return todo.length;
}
__name(resolveIngredients, "resolveIngredients");
var MATCH_SQL = /* @__PURE__ */ __name((where) => `
  SELECT rp.recipe_id, rp.ingredient_idx, rp.product_id, rp.quantity_milli, p.name, p.image_url, p.is_weight,
         p.package_label, p.gross_grams, o.unit_price_kop, o.unit_regular_kop, o.in_stock, o.observed_at
  FROM recipe_products rp
  JOIN recipes r ON r.id = rp.recipe_id
  JOIN users u ON u.id = r.user_id
  LEFT JOIN products p ON p.product_id = rp.product_id
  LEFT JOIN price_observations o ON o.id = (
    SELECT id FROM price_observations WHERE product_id = rp.product_id AND store_id = COALESCE(u.lenta_store_id, 10)
    ORDER BY observed_at DESC, id DESC LIMIT 1)
  WHERE ${where}
  ORDER BY rp.recipe_id, rp.ingredient_idx`, "MATCH_SQL");
function discountOf(unit, regular) {
  if (unit === null || regular === null || regular <= unit || regular <= 0) return null;
  const pct = Math.trunc((regular - unit) * 100 / regular);
  return pct >= 1 ? pct : null;
}
__name(discountOf, "discountOf");
function lineSavingsKop(unit, regular, quantityMilli) {
  if (unit === null || regular === null || !quantityMilli || regular <= unit) return 0;
  return mulMilliHalfUp(kopecks(regular - unit), quantityMilli);
}
__name(lineSavingsKop, "lineSavingsKop");
function productOf(m) {
  if (!m.product_id || m.name === null) return null;
  return {
    productId: m.product_id,
    name: m.name,
    imageUrl: m.image_url,
    isWeight: m.is_weight === 1,
    packageLabel: m.package_label,
    grossGrams: m.gross_grams,
    unitPriceKop: m.unit_price_kop,
    unitRegularPriceKop: m.unit_regular_kop,
    isOwnBrand: isOwnBrand(m.name),
    discountPercent: discountOf(m.unit_price_kop, m.unit_regular_kop),
    inStock: m.in_stock === null ? null : m.in_stock === 1,
    priceObservedAt: m.observed_at
  };
}
__name(productOf, "productOf");
async function recipeDetail(c, userId, row) {
  const ingredients = JSON.parse(row.ingredients_json);
  await resolveIngredients(c, userId, row.id, ingredients);
  const matches = (await c.env.DB.prepare(MATCH_SQL("rp.recipe_id = ?1")).bind(row.id).all()).results;
  const byIdx = new Map(matches.map((m) => [m.ingredient_idx, m]));
  const lines = ingredients.map((ing, idx) => {
    const m = byIdx.get(idx);
    const product = m ? productOf(m) : null;
    const quantityMilli = product ? m.quantity_milli : null;
    const lineKop = product && product.unitPriceKop !== null && quantityMilli ? mulMilliHalfUp(kopecks(product.unitPriceKop), quantityMilli) : null;
    return {
      idx,
      ...ing,
      atHome: !needsProduct(ing),
      matchState: !needsProduct(ing) ? "not_needed" : !m ? "pending" : product ? "matched" : "not_found",
      product,
      quantityMilli,
      lineEstimateKop: lineKop,
      lineSavingsKop: product ? lineSavingsKop(product.unitPriceKop, product.unitRegularPriceKop, quantityMilli) : 0,
      // Staples («обычно есть дома») are bought only on explicit request (POST …/ingredients/:idx/to-basket).
      inBasketPlan: !!product && !ing.optional && needsProduct(ing)
    };
  });
  const toBuy = lines.filter((l) => l.inBasketPlan && l.lineEstimateKop !== null);
  return {
    recipe: { ...cardOf(row), steps: JSON.parse(row.steps_json) },
    ingredients: lines,
    totalEstimateKop: sum(toBuy.map((l) => kopecks(l.lineEstimateKop))),
    savingsKop: sum(toBuy.map((l) => kopecks(l.lineSavingsKop))),
    ownBrandCount: toBuy.filter((l) => l.product?.isOwnBrand).length,
    promoCount: toBuy.filter((l) => (l.product?.discountPercent ?? 0) > 0).length,
    pendingCount: lines.filter((l) => l.matchState === "pending").length,
    priceSource: "\u0426\u0435\u043D\u044B \u0438\u0437 \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0430 \u041B\u0435\u043D\u0442\u044B \u0434\u043B\u044F \u0432\u0430\u0448\u0435\u0433\u043E \u043C\u0430\u0433\u0430\u0437\u0438\u043D\u0430; \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u2014 \u0431\u043B\u0438\u0436\u0430\u0439\u0448\u0430\u044F \u0443\u043F\u0430\u043A\u043E\u0432\u043A\u0430, \u043E\u043A\u0440\u0443\u0433\u043B\u0451\u043D\u043D\u0430\u044F \u0432\u0432\u0435\u0440\u0445"
  };
}
__name(recipeDetail, "recipeDetail");
function mergedQuantityMilli(n) {
  const mass = n.ings.every((i) => i.unit === "\u0433" || i.unit === "\u043A\u0433");
  const vol = n.ings.every((i) => i.unit === "\u043C\u043B" || i.unit === "\u043B");
  const pcs = n.ings.every((i) => i.unit === "\u0448\u0442");
  if (mass) return purchaseQuantityMilli({ unit: "\u0433", amount: n.ings.reduce((a, i) => a + (i.amount ?? 0) * (i.unit === "\u043A\u0433" ? 1e3 : 1), 0) }, n.product);
  if (vol) return purchaseQuantityMilli({ unit: "\u043C\u043B", amount: n.ings.reduce((a, i) => a + (i.amount ?? 0) * (i.unit === "\u043B" ? 1e3 : 1), 0) }, n.product);
  if (pcs) return purchaseQuantityMilli({ unit: "\u0448\u0442", amount: n.ings.reduce((a, i) => a + (i.amount ?? 0), 0) }, n.product);
  return Math.min(n.summedMilli, 1e6);
}
__name(mergedQuantityMilli, "mergedQuantityMilli");
async function planView(c, userId) {
  const db = c.env.DB;
  const plan = (await db.prepare(`SELECT ${RECIPE_COLS} FROM recipes WHERE user_id = ?1 AND in_plan = 1 ORDER BY decided_at, id`).bind(userId).all()).results;
  let budget = MAX_RESOLVE;
  for (const r of plan) {
    if (budget <= 0) break;
    budget -= await resolveIngredients(c, userId, r.id, JSON.parse(r.ingredients_json), budget);
  }
  const matches = plan.length ? (await db.prepare(MATCH_SQL("r.user_id = ?1 AND r.in_plan = 1")).bind(userId).all()).results : [];
  const ingsOf = new Map(plan.map((r) => [r.id, JSON.parse(r.ingredients_json)]));
  const needs = /* @__PURE__ */ new Map();
  let pending = 0;
  for (const r of plan) {
    const ings = ingsOf.get(r.id);
    const resolved = new Set(matches.filter((m) => m.recipe_id === r.id).map((m) => m.ingredient_idx));
    pending += ings.filter((i, idx) => needsProduct(i) && !resolved.has(idx)).length;
  }
  for (const m of matches) {
    const ing = ingsOf.get(m.recipe_id)?.[m.ingredient_idx];
    const product = productOf(m);
    if (!ing || !product || ing.optional || !needsProduct(ing) || !m.quantity_milli) continue;
    const n = needs.get(product.productId) ?? { productId: product.productId, product, ings: [], summedMilli: 0, recipes: /* @__PURE__ */ new Set() };
    n.ings.push(ing);
    n.summedMilli += m.quantity_milli;
    n.recipes.add(m.recipe_id);
    needs.set(product.productId, n);
  }
  const items = [...needs.values()].map((n) => {
    const quantityMilli = mergedQuantityMilli(n);
    const unit = n.product.unitPriceKop;
    return {
      ...n.product,
      quantityMilli,
      lineEstimateKop: unit === null ? null : mulMilliHalfUp(kopecks(unit), quantityMilli),
      lineSavingsKop: lineSavingsKop(unit, n.product.unitRegularPriceKop, quantityMilli),
      forRecipes: [...n.recipes],
      ingredientNames: [...new Set(n.ings.map((i) => i.name))]
    };
  });
  const atHome = [...new Set(plan.flatMap((r) => ingsOf.get(r.id).filter((i) => !needsProduct(i)).map((i) => i.name)))];
  return {
    recipes: plan.map(cardOf),
    items,
    totalEstimateKop: sum(items.filter((i) => i.lineEstimateKop !== null).map((i) => kopecks(i.lineEstimateKop))),
    savingsKop: sum(items.map((i) => kopecks(i.lineSavingsKop))),
    ownBrandCount: items.filter((i) => i.isOwnBrand).length,
    promoCount: items.filter((i) => (i.discountPercent ?? 0) > 0).length,
    pendingCount: pending,
    atHome
  };
}
__name(planView, "planView");
async function logEvent(c, userId, type, recipeId, st = {}) {
  try {
    await c.env.DB.prepare(
      `INSERT INTO events (user_id, at, type, recipe_id, items, amount_kop, own_brand_items, promo_items, savings_kop)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`
    ).bind(userId, nowIso(), type, recipeId, st.items ?? 0, st.amountKop ?? 0, st.ownBrandItems ?? 0, st.promoItems ?? 0, st.savingsKop ?? 0).run();
  } catch (e) {
    console.warn("events.log failed", type, e instanceof Error ? e.message : e);
  }
}
__name(logEvent, "logEvent");
var pctOf = /* @__PURE__ */ __name((a, b) => b > 0 ? Math.trunc((a * 200 + b) / (b * 2)) : null, "pctOf");
async function insights(c, userId) {
  const db = c.env.DB;
  const [byType, recipesToBasket, liked] = await db.batch([
    db.prepare(
      `SELECT type, COUNT(*) AS n, COALESCE(SUM(items), 0) AS items, COALESCE(SUM(amount_kop), 0) AS amount,
                COALESCE(SUM(own_brand_items), 0) AS own, COALESCE(SUM(promo_items), 0) AS promo, COALESCE(SUM(savings_kop), 0) AS savings,
                MIN(at) AS first_at
         FROM events WHERE user_id = ?1 GROUP BY type`
    ).bind(userId),
    db.prepare(`SELECT COUNT(DISTINCT recipe_id) AS n FROM events WHERE user_id = ?1 AND type = 'recipe_to_basket'`).bind(userId),
    db.prepare(`SELECT COUNT(*) AS n FROM recipes WHERE user_id = ?1 AND status = 'liked'`).bind(userId)
  ]);
  const rows = byType?.results ?? [];
  const get = /* @__PURE__ */ __name((t) => rows.find((r) => r.type === t) ?? { type: t, n: 0, items: 0, amount: 0, own: 0, promo: 0, savings: 0, first_at: null }, "get");
  const gen = get("recipes_generated");
  const likes = get("recipe_liked");
  const dislikes = get("recipe_disliked");
  const baskets = [get("recipe_to_basket"), get("plan_to_basket")];
  const basketEvents = baskets.reduce((a, r) => a + r.n, 0);
  const basketItems = baskets.reduce((a, r) => a + r.items, 0);
  const basketAmount = baskets.reduce((a, r) => a + r.amount, 0);
  const ownItems = baskets.reduce((a, r) => a + r.own, 0);
  const promoItems = baskets.reduce((a, r) => a + r.promo, 0);
  const savings = baskets.reduce((a, r) => a + r.savings, 0);
  const distinctToBasket = recipesToBasket?.results[0]?.n ?? 0;
  const likedNow = liked?.results[0]?.n ?? 0;
  const firstAt = rows.map((r) => r.first_at).filter(Boolean).sort()[0] ?? null;
  return {
    since: firstAt,
    recipesGenerated: gen.items,
    swipes: likes.n + dislikes.n,
    likes: likes.n,
    likeRatePercent: pctOf(likes.n, likes.n + dislikes.n),
    likedRecipes: likedNow,
    recipesAddedToBasket: distinctToBasket,
    recipeToBasketPercent: pctOf(distinctToBasket, likedNow),
    basketActions: basketEvents,
    itemsAddedFromRecipes: basketItems,
    amountAddedFromRecipesKop: basketAmount,
    averageRecipeBasketKop: basketEvents > 0 ? Math.trunc((basketAmount * 2 + basketEvents) / (basketEvents * 2)) : null,
    ownBrandSharePercent: pctOf(ownItems, basketItems),
    promoSharePercent: pctOf(promoItems, basketItems),
    customerSavingsKop: savings,
    extraItems: get("ingredient_to_basket").n,
    substitutions: get("substitution").n,
    note: "\u0414\u0430\u043D\u043D\u044B\u0435 \u044D\u0442\u043E\u0433\u043E \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 (\u0434\u0435\u043C\u043E). \u0412 \u043F\u0438\u043B\u043E\u0442\u0435 \u0442\u0435 \u0436\u0435 \u043C\u0435\u0442\u0440\u0438\u043A\u0438 \u0441\u0447\u0438\u0442\u0430\u044E\u0442\u0441\u044F \u043F\u043E \u0433\u0440\u0443\u043F\u043F\u0435 \u043F\u043E\u043A\u0443\u043F\u0430\u0442\u0435\u043B\u0435\u0439 \u0438 \u0441\u0440\u0430\u0432\u043D\u0438\u0432\u0430\u044E\u0442\u0441\u044F \u0441 \u043A\u043E\u043D\u0442\u0440\u043E\u043B\u044C\u043D\u043E\u0439 \u0433\u0440\u0443\u043F\u043F\u043E\u0439."
  };
}
__name(insights, "insights");
async function addToBasket(c, userId, items) {
  const now = nowIso();
  const db = c.env.DB;
  if (items.length === 0) return 0;
  await db.batch(
    items.map(
      (i) => db.prepare(
        `INSERT INTO basket_items (user_id, product_id, quantity_milli, added_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
           ON CONFLICT(user_id, product_id) DO UPDATE SET quantity_milli = MAX(basket_items.quantity_milli, excluded.quantity_milli),
             updated_at = excluded.updated_at`
      ).bind(userId, i.productId, Math.min(i.quantityMilli, 1e6), now)
    )
  );
  return items.length;
}
__name(addToBasket, "addToBasket");
async function contextFor(c, userId) {
  const db = c.env.DB;
  let promoProducts = [];
  let allPromos = [];
  try {
    allPromos = (await currentPromos(c, await storeOf2(c, userId))).map((p2) => p2.shortName);
    const start = allPromos.length > 0 ? Date.now() % allPromos.length : 0;
    promoProducts = [...allPromos.slice(start), ...allPromos.slice(0, start)].slice(0, 6);
  } catch (e) {
    console.warn("promos unavailable", e instanceof Error ? e.message : e);
  }
  const [freq, liked, disliked, recent, prefs] = await db.batch([
    db.prepare(
      `SELECT l.name, COUNT(*) AS n FROM receipt_lines l JOIN receipts r ON r.id = l.receipt_id
         WHERE r.user_id = ?1 GROUP BY l.product_id ORDER BY n DESC LIMIT 25`
    ).bind(userId),
    db.prepare(`SELECT title FROM recipes WHERE user_id = ?1 AND status = 'liked' ORDER BY COALESCE(rating, 3) DESC, decided_at DESC LIMIT 10`).bind(userId),
    db.prepare(`SELECT title FROM recipes WHERE user_id = ?1 AND status = 'disliked' ORDER BY decided_at DESC LIMIT 50`).bind(userId),
    db.prepare("SELECT title FROM recipes WHERE user_id = ?1 ORDER BY id DESC LIMIT 30").bind(userId),
    db.prepare("SELECT food_notes, servings FROM user_preferences WHERE user_id = ?1").bind(userId)
  ]);
  const titles = /* @__PURE__ */ __name((r) => (r?.results ?? []).map((x) => x.title), "titles");
  const p = prefs?.results[0];
  return {
    // Receipt names are long ("Молоко NEO 0,5%, 950г"): keep the first words only — no prices are sent.
    frequentProducts: (freq?.results ?? []).map((x) => x.name.split(/[,(]/)[0].trim().split(/\s+/).slice(0, 3).join(" ")),
    liked: titles(liked),
    disliked: titles(disliked),
    avoidTitles: titles(recent),
    foodNotes: p?.food_notes ?? "",
    servings: p?.servings ?? 2,
    promoProducts,
    dishes: dishProvider.pick({ recent: titles(recent), disliked: titles(disliked), promos: allPromos, random: Math.random }).map((d) => ({ name: d.name, airfryer: !!d.airfryer })),
    count: RECIPES_PER_CALL
  };
}
__name(contextFor, "contextFor");
async function insertRecipes(c, userId, model, list) {
  const now = nowIso();
  const db = c.env.DB;
  if (list.length === 0) return [];
  const res = await db.batch(
    list.map(
      (r) => db.prepare(
        `INSERT INTO recipes (user_id, created_at, source, title, summary, time_minutes, servings, difficulty, kcal_per_serving,
             tags_json, ingredients_json, steps_json, photo_prompt) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13) RETURNING id`
      ).bind(
        userId,
        now,
        model,
        r.title,
        r.summary,
        r.timeMinutes,
        r.servings,
        r.difficulty,
        r.kcalPerServing,
        JSON.stringify(r.tags),
        JSON.stringify(r.ingredients),
        JSON.stringify(r.steps),
        r.photoPrompt
      )
    )
  );
  return res.map((r) => r.results[0].id);
}
__name(insertRecipes, "insertRecipes");
async function ensureImage(c, row) {
  const db = c.env.DB;
  const ai = aiProvider.get(c);
  if (!ai) return "ai_not_configured";
  const have = await db.prepare("SELECT 1 AS x FROM recipe_images WHERE recipe_id = ?1 AND style_version = ?2").bind(row.id, IMAGE_STYLE_VERSION).first();
  if (have) return true;
  const day = nowIso().slice(0, 10);
  const reserved = await db.prepare(
    `INSERT INTO ai_usage (day, calls, images) VALUES (?1, 0, 1)
       ON CONFLICT(day) DO UPDATE SET images = ai_usage.images + 1 WHERE ai_usage.images < ?2 RETURNING images`
  ).bind(day, AI_DAILY_IMAGE_LIMIT).first();
  if (!reserved) return "daily_image_limit";
  const t0 = Date.now();
  try {
    let photoPrompt = row.photo_prompt;
    if (!photoPrompt && row.ingredients_json) {
      const ings = JSON.parse(row.ingredients_json);
      photoPrompt = await describeDishInEnglish(ai, { title: row.title, summary: row.summary ?? "", ingredientNames: ings.map((i) => i.name) });
      if (photoPrompt) await db.prepare("UPDATE recipes SET photo_prompt = ?1 WHERE id = ?2").bind(photoPrompt, row.id).run();
    }
    const prompt = imagePrompt({ title: row.title, photoPrompt });
    const img = await generateDishImage(ai, prompt);
    await db.prepare(
      `INSERT INTO recipe_images (recipe_id, created_at, model, mime, data_b64, style_version) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(recipe_id) DO UPDATE SET created_at = excluded.created_at, model = excluded.model, mime = excluded.mime,
           data_b64 = excluded.data_b64, style_version = excluded.style_version`
    ).bind(row.id, nowIso(), img.model, img.mime, img.b64, IMAGE_STYLE_VERSION).run();
    console.log("recipes.image", { recipeId: row.id, model: img.model, note: img.note, mime: img.mime, ms: Date.now() - t0, b64Chars: img.b64.length, photoPrompt });
    lastImageNote.set(row.id, img.note ?? "");
    return true;
  } catch (e) {
    const reason = e instanceof Error ? e.message.slice(0, 200) : "error";
    console.warn("recipes.image failed", { recipeId: row.id, ms: Date.now() - t0, error: reason });
    return `generation_failed: ${reason}`;
  }
}
__name(ensureImage, "ensureImage");
var lastImageNote = /* @__PURE__ */ new Map();
function background(c, p) {
  try {
    c.executionCtx.waitUntil(p);
  } catch {
    void p;
  }
}
__name(background, "background");
async function feed(c, userId) {
  const rows = (await c.env.DB.prepare(`SELECT ${RECIPE_COLS} FROM recipes WHERE user_id = ?1 AND status = 'new' ORDER BY id DESC LIMIT 20`).bind(userId).all()).results;
  const day = nowIso().slice(0, 10);
  const usage = await c.env.DB.prepare("SELECT calls FROM ai_usage WHERE day = ?1").bind(day).first();
  return { recipes: rows.map(cardOf), aiCallsToday: usage?.calls ?? 0, aiDailyLimit: AI_DAILY_CALL_LIMIT, aiConfigured: !!aiProvider.get(c) };
}
__name(feed, "feed");
function registerRecipeRoutes(app2, requireSession2) {
  app2.get("/api/v1/recipes/feed", requireSession2, async (c) => c.json(await feed(c, c.get("session").userId)));
  app2.post("/api/v1/recipes/feed/reset", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const res = await c.env.DB.prepare(`DELETE FROM recipes WHERE user_id = ?1 AND status = 'new' AND in_plan = 0 AND rating IS NULL RETURNING id`).bind(userId).all();
    return c.json({ removed: res.results.length, ...await feed(c, userId) });
  });
  app2.post("/api/v1/recipes/generate", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const ai = aiProvider.get(c);
    if (!ai) return c.json({ error: "ai_not_configured" }, 503);
    const db = c.env.DB;
    const pending = await db.prepare(`SELECT COUNT(*) AS n FROM recipes WHERE user_id = ?1 AND status = 'new'`).bind(userId).first();
    if ((pending?.n ?? 0) >= MAX_PENDING) return c.json({ error: "feed_full", ...await feed(c, userId) }, 409);
    const day = nowIso().slice(0, 10);
    const reserved = await db.prepare(
      `INSERT INTO ai_usage (day, calls) VALUES (?1, 1)
         ON CONFLICT(day) DO UPDATE SET calls = ai_usage.calls + 1 WHERE ai_usage.calls < ?2 RETURNING calls`
    ).bind(day, AI_DAILY_CALL_LIMIT).first();
    if (!reserved) return c.json({ error: "ai_daily_limit", aiDailyLimit: AI_DAILY_CALL_LIMIT }, 429);
    const ctx = await contextFor(c, userId);
    const primary = c.env.AI_MODEL || DEFAULT_AI_MODEL;
    const models = primary === FALLBACK_AI_MODEL ? [primary] : [primary, FALLBACK_AI_MODEL];
    let model = primary;
    let out = null;
    let attempts = [];
    if (ctx.dishes?.length) {
      const per = await generateForDishes(ai, models, ctx);
      attempts = per;
      const recipes = [];
      const reasons = [];
      for (const p of per) {
        if (p.recipe && sameDish(p.dish, p.recipe.title)) {
          recipes.push(p.recipe);
          model = p.model ?? model;
        } else {
          reasons.push(p.recipe ? `not_requested:${p.recipe.title.slice(0, 40)}` : `failed:${p.dish}`);
          for (const t of p.tries) reasons.push(...(t.reasons ?? []).map((r) => `${p.dish}: ${r}`));
        }
      }
      out = { recipes, rejected: per.length - recipes.length, reasons };
    } else {
      for (const m of models) {
        model = m;
        const t0 = Date.now();
        try {
          const r = await generateRecipes(ai, m, ctx);
          attempts.push({ model: m, ms: Date.now() - t0, valid: r.recipes.length, rejected: r.rejected, ...r.diag });
          out = { recipes: r.recipes, rejected: r.rejected, reasons: r.reasons };
          if (r.recipes.length > 0) break;
        } catch (e) {
          attempts.push({ model: m, ms: Date.now() - t0, error: e instanceof Error ? e.message.slice(0, 200) : "error" });
        }
      }
    }
    console.log("recipes.generate", { attempts });
    if (!out || out.recipes.length === 0) {
      await db.prepare("UPDATE ai_usage SET failures = failures + 1 WHERE day = ?1").bind(day).run();
      console.warn("recipes.generate failed", { attempts });
      return c.json({ error: "ai_failed", rejectReasons: (out?.reasons ?? []).slice(0, 10), ...await feed(c, userId) }, 502);
    }
    const fresh = out.recipes.slice(0, RECIPES_PER_CALL);
    const ids = await insertRecipes(c, userId, model, fresh);
    await logEvent(c, userId, "recipes_generated", null, { items: ids.length });
    try {
      let budget = MAX_RESOLVE;
      for (const [k, id] of ids.entries()) {
        budget -= await resolveIngredients(c, userId, id, fresh[k].ingredients, Math.min(4, budget));
      }
    } catch (e) {
      console.warn("recipes.generate: product matching postponed", e instanceof Error ? e.message : e);
    }
    background(c, Promise.allSettled(ids.map((id, k) => ensureImage(c, { id, title: fresh[k].title, photo_prompt: fresh[k].photoPrompt, summary: fresh[k].summary, ingredients_json: JSON.stringify(fresh[k].ingredients) }))));
    return c.json({
      generated: Math.min(out.recipes.length, RECIPES_PER_CALL),
      rejected: out.rejected,
      rejectReasons: out.reasons.slice(0, 10),
      ...await feed(c, userId)
    });
  });
  app2.get("/api/v1/recipes", requireSession2, async (c) => {
    const status = c.req.query("status") ?? "liked";
    if (status !== "liked" && status !== "disliked") return c.json({ error: "invalid_request" }, 400);
    const rows = (await c.env.DB.prepare(`SELECT ${RECIPE_COLS} FROM recipes WHERE user_id = ?1 AND status = ?2 ORDER BY decided_at DESC, id DESC LIMIT 100`).bind(c.get("session").userId, status).all()).results;
    return c.json({ recipes: rows.map(cardOf) });
  });
  app2.get("/api/v1/recipes/:id/image", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const row = await loadRecipe(c, userId, c.req.param("id") ?? "");
    if (!row) return c.json({ error: "not_found" }, 404);
    if (row.has_photo !== 1) {
      const made = await ensureImage(c, row);
      const old = made === true ? null : await c.env.DB.prepare("SELECT 1 AS x FROM recipe_images WHERE recipe_id = ?1").bind(row.id).first();
      if (made !== true && !old) return c.json({ error: "no_image", reason: made }, 404);
    }
    const img = await c.env.DB.prepare("SELECT mime, model, data_b64 FROM recipe_images WHERE recipe_id = ?1").bind(row.id).first();
    if (!img) return c.json({ error: "no_image" }, 404);
    const headers = { "Content-Type": img.mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Image-Model": img.model };
    const note = lastImageNote.get(row.id);
    if (note) headers["X-Image-Note"] = note.replace(/[^\x20-\x7E]/g, "?");
    lastImageNote.delete(row.id);
    return new Response(base64Bytes(img.data_b64), { headers });
  });
  app2.get("/api/v1/recipes/:id", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const row = await loadRecipe(c, userId, c.req.param("id") ?? "");
    if (!row) return c.json({ error: "not_found" }, 404);
    try {
      return c.json(await recipeDetail(c, userId, row));
    } catch (e) {
      if (e instanceof CatalogError) return c.json({ error: "catalog_unavailable" }, 502);
      throw e;
    }
  });
  app2.put("/api/v1/recipes/:id", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const row = await loadRecipe(c, userId, c.req.param("id") ?? "");
    if (!row) return c.json({ error: "not_found" }, 404);
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    if (!isRecord(b)) return c.json({ error: "invalid_request" }, 400);
    const status = b["status"] ?? row.status;
    const rating = "rating" in b ? b["rating"] : row.rating;
    const inPlan = "inPlan" in b ? b["inPlan"] : row.in_plan === 1;
    if (status !== "liked" && status !== "disliked" && status !== "new" || rating !== null && (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) || typeof inPlan !== "boolean") {
      return c.json({ error: "invalid_request" }, 400);
    }
    const finalStatus = status === "disliked" ? "disliked" : inPlan || rating !== null ? "liked" : status;
    const finalPlan = finalStatus === "disliked" ? 0 : inPlan ? 1 : 0;
    await c.env.DB.prepare("UPDATE recipes SET status = ?1, rating = ?2, in_plan = ?3, decided_at = ?4 WHERE id = ?5 AND user_id = ?6").bind(finalStatus, rating, finalPlan, finalStatus === "new" ? null : nowIso(), row.id, userId).run();
    if (finalStatus !== row.status && (finalStatus === "liked" || finalStatus === "disliked")) {
      await logEvent(c, userId, finalStatus === "liked" ? "recipe_liked" : "recipe_disliked", row.id);
    }
    const updated = await loadRecipe(c, userId, String(row.id));
    return c.json({ recipe: cardOf(updated) });
  });
  app2.post("/api/v1/recipes/:id/ingredients/:idx/to-basket", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const row = await loadRecipe(c, userId, c.req.param("id") ?? "");
    const idxText = c.req.param("idx") ?? "";
    if (!row || !/^\d{1,2}$/.test(idxText)) return c.json({ error: "not_found" }, 404);
    const idx = Number(idxText);
    const ing = JSON.parse(row.ingredients_json)[idx];
    if (!ing) return c.json({ error: "not_found" }, 404);
    const db = c.env.DB;
    let m = (await db.prepare(MATCH_SQL("rp.recipe_id = ?1 AND rp.ingredient_idx = ?2")).bind(row.id, idx).all()).results[0];
    if (!m || !m.product_id) {
      const storeId = await storeOf2(c, userId);
      let found = null;
      try {
        const res = await fetchItems(storeId, { query: ing.searchQuery, offset: 0, limit: 8 });
        found = pickProduct(ing.searchQuery, res.items) ?? pickProduct(ing.name, res.items);
      } catch (e) {
        if (e instanceof CatalogError) return c.json({ error: "catalog_unavailable" }, 502);
        throw e;
      }
      if (!found) return c.json({ error: "product_not_found" }, 404);
      const now = nowIso();
      await db.batch([
        ...productStatements(c, found, storeId, now),
        db.prepare(
          `INSERT INTO recipe_products (recipe_id, ingredient_idx, product_id, quantity_milli, resolved_at) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(recipe_id, ingredient_idx) DO UPDATE SET product_id = excluded.product_id,
               quantity_milli = excluded.quantity_milli, resolved_at = excluded.resolved_at`
        ).bind(row.id, idx, found.id, purchaseQuantityMilli(ing, found), now)
      ]);
      m = (await db.prepare(MATCH_SQL("rp.recipe_id = ?1 AND rp.ingredient_idx = ?2")).bind(row.id, idx).all()).results[0];
    }
    const product = m ? productOf(m) : null;
    if (!m || !product || !m.quantity_milli) return c.json({ error: "product_not_found" }, 404);
    await addToBasket(c, userId, [{ productId: product.productId, quantityMilli: m.quantity_milli }]);
    const lineKop = product.unitPriceKop === null ? 0 : mulMilliHalfUp(kopecks(product.unitPriceKop), m.quantity_milli);
    await logEvent(c, userId, "ingredient_to_basket", row.id, {
      items: 1,
      amountKop: lineKop,
      ownBrandItems: product.isOwnBrand ? 1 : 0,
      promoItems: product.discountPercent ? 1 : 0,
      savingsKop: lineSavingsKop(product.unitPriceKop, product.unitRegularPriceKop, m.quantity_milli)
    });
    return c.json({
      added: 1,
      product,
      quantityMilli: m.quantity_milli,
      lineEstimateKop: product.unitPriceKop === null ? null : mulMilliHalfUp(kopecks(product.unitPriceKop), m.quantity_milli)
    });
  });
  app2.post("/api/v1/recipes/:id/to-basket", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const row = await loadRecipe(c, userId, c.req.param("id") ?? "");
    if (!row) return c.json({ error: "not_found" }, 404);
    const d = await recipeDetail(c, userId, row);
    const items = d.ingredients.filter((l) => l.inBasketPlan && l.product && l.quantityMilli).map((l) => ({ productId: l.product.productId, quantityMilli: l.quantityMilli }));
    const added = await addToBasket(c, userId, items);
    if (added > 0) {
      await logEvent(c, userId, "recipe_to_basket", row.id, {
        items: added,
        amountKop: d.totalEstimateKop,
        ownBrandItems: d.ownBrandCount,
        promoItems: d.promoCount,
        savingsKop: d.savingsKop
      });
    }
    return c.json({ added, pendingCount: d.pendingCount, totalEstimateKop: d.totalEstimateKop, savingsKop: d.savingsKop });
  });
  app2.get("/api/v1/insights", requireSession2, async (c) => c.json(await insights(c, c.get("session").userId)));
  app2.get("/api/v1/promos", requireSession2, async (c) => {
    try {
      const promos = await currentPromos(c, await storeOf2(c, c.get("session").userId));
      return c.json({ promos, minDiscountPercent: STRONG_DISCOUNT_PERCENT });
    } catch (e) {
      if (e instanceof CatalogError) return c.json({ error: "catalog_unavailable" }, 502);
      throw e;
    }
  });
  app2.get("/api/v1/recipes/:id/ingredients/:idx/alternatives", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const row = await loadRecipe(c, userId, c.req.param("id") ?? "");
    const idxText = c.req.param("idx") ?? "";
    if (!row || !/^\d{1,2}$/.test(idxText)) return c.json({ error: "not_found" }, 404);
    const idx = Number(idxText);
    const ing = JSON.parse(row.ingredients_json)[idx];
    if (!ing) return c.json({ error: "not_found" }, 404);
    const current = await c.env.DB.prepare("SELECT product_id FROM recipe_products WHERE recipe_id = ?1 AND ingredient_idx = ?2").bind(row.id, idx).first();
    let items;
    try {
      items = (await fetchItems(await storeOf2(c, userId), { query: ing.searchQuery, offset: 0, limit: 16 })).items;
    } catch (e) {
      if (e instanceof CatalogError) return c.json({ error: "catalog_unavailable" }, 502);
      throw e;
    }
    const stems = words(ing.searchQuery).map(stem);
    const options = items.filter((p) => p.inStock && stems.some((s) => p.name.toLowerCase().replace(/ё/g, "\u0435").includes(s))).map((p) => {
      const quantityMilli = purchaseQuantityMilli(ing, p);
      return {
        productId: p.id,
        name: p.name,
        imageUrl: p.imageUrl,
        isWeight: p.isWeight,
        quantityMilli,
        lineEstimateKop: mulMilliHalfUp(kopecks(p.unitPriceKop), quantityMilli),
        lineSavingsKop: lineSavingsKop(p.unitPriceKop, p.unitRegularPriceKop, quantityMilli),
        discountPercent: discountOf(p.unitPriceKop, p.unitRegularPriceKop),
        isOwnBrand: isOwnBrand(p.name),
        isCurrent: p.id === current?.product_id
      };
    }).sort((a, b) => a.lineEstimateKop - b.lineEstimateKop).slice(0, 10);
    return c.json({ ingredient: ing, options });
  });
  app2.put("/api/v1/recipes/:id/ingredients/:idx", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const row = await loadRecipe(c, userId, c.req.param("id") ?? "");
    const idxText = c.req.param("idx") ?? "";
    if (!row || !/^\d{1,2}$/.test(idxText)) return c.json({ error: "not_found" }, 404);
    const idx = Number(idxText);
    const ing = JSON.parse(row.ingredients_json)[idx];
    if (!ing) return c.json({ error: "not_found" }, 404);
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const productId = isRecord(parsed.body) ? parsed.body["productId"] : null;
    if (typeof productId !== "string" || !/^\d{1,12}$/.test(productId)) return c.json({ error: "invalid_request" }, 400);
    const storeId = await storeOf2(c, userId);
    let p;
    try {
      p = await fetchItem(storeId, productId);
    } catch (e) {
      if (e instanceof CatalogError) return c.json({ error: "catalog_unavailable" }, 502);
      throw e;
    }
    if (!p || !p.inStock) return c.json({ error: "product_unavailable" }, 409);
    const now = nowIso();
    const db = c.env.DB;
    await db.batch([
      ...productStatements(c, p, storeId, now),
      db.prepare(
        `INSERT INTO recipe_products (recipe_id, ingredient_idx, product_id, quantity_milli, resolved_at) VALUES (?1, ?2, ?3, ?4, ?5)
           ON CONFLICT(recipe_id, ingredient_idx) DO UPDATE SET product_id = excluded.product_id,
             quantity_milli = excluded.quantity_milli, resolved_at = excluded.resolved_at`
      ).bind(row.id, idx, p.id, purchaseQuantityMilli(ing, p), now)
    ]);
    await logEvent(c, userId, "substitution", row.id, { items: 1, ownBrandItems: isOwnBrand(p.name) ? 1 : 0, promoItems: p.discountPercent ? 1 : 0 });
    return c.json(await recipeDetail(c, userId, row));
  });
  app2.get("/api/v1/plan", requireSession2, async (c) => c.json(await planView(c, c.get("session").userId)));
  app2.post("/api/v1/plan/to-basket", requireSession2, async (c) => {
    const userId = c.get("session").userId;
    const p = await planView(c, userId);
    const added = await addToBasket(c, userId, p.items.map((i) => ({ productId: i.productId, quantityMilli: i.quantityMilli })));
    if (added > 0) {
      await logEvent(c, userId, "plan_to_basket", null, {
        items: added,
        amountKop: p.totalEstimateKop,
        ownBrandItems: p.ownBrandCount,
        promoItems: p.promoCount,
        savingsKop: p.savingsKop
      });
    }
    return c.json({ added, pendingCount: p.pendingCount, totalEstimateKop: p.totalEstimateKop, savingsKop: p.savingsKop });
  });
}
__name(registerRecipeRoutes, "registerRecipeRoutes");

// src/security-headers.ts
var SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://cdn.api.lenta.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000"
};

// src/index.ts
var app = new Hono3();
app.use("*", async (c, next) => {
  await next();
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) c.res.headers.set(k, v);
  if (c.req.path.startsWith("/api/") && !c.res.headers.has("Cache-Control")) c.res.headers.set("Cache-Control", "no-store");
});
app.use("/api/*", async (c, next) => {
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    const isIngest = c.req.path.startsWith("/api/v1/ingest/");
    const origin = c.req.header("Origin");
    const host = new URL(c.req.url).host;
    if (!isIngest && (!origin || new URL(origin).host !== host)) return c.json({ error: "forbidden_origin" }, 403);
    if (!(c.req.header("Content-Type") ?? "").toLowerCase().startsWith("application/json")) {
      return c.json({ error: "json_required" }, 415);
    }
  }
  await next();
});
app.get("/api/v1/health", async (c) => {
  let db = "ok";
  let schemaVersion = null;
  try {
    const row = await c.env.DB.prepare("SELECT value FROM app_meta WHERE key = 'schema_version'").first();
    schemaVersion = row?.value ?? null;
  } catch {
    db = "error";
  }
  return c.json({
    ok: db === "ok",
    service: "lenta-grocery-ai",
    version: c.env.APP_VERSION ?? "dev",
    db,
    schemaVersion,
    authConfigured: Boolean(c.env.OWNER_PASSWORD_SHA256),
    time: (/* @__PURE__ */ new Date()).toISOString()
  });
});
app.post("/api/v1/auth/login", async (c) => {
  let password;
  try {
    password = (await c.req.json()).password;
  } catch {
    return c.json({ error: "invalid_json" }, 400);
  }
  if (typeof password !== "string" || password.length < 1 || password.length > 256) {
    return c.json({ error: "invalid_request" }, 400);
  }
  const result = await login(c.env, password, c.req.header("User-Agent") ?? null);
  switch (result.kind) {
    case "ok":
      c.header("Set-Cookie", sessionCookie(result.token, SESSION_TTL_SECONDS));
      return c.json({ ok: true, expiresAt: result.expiresAt });
    case "not_configured":
      return c.json({ error: "auth_not_configured" }, 503);
    case "throttled":
      c.header("Retry-After", String(result.retryAfterSeconds));
      return c.json({ error: "too_many_attempts", retryAfterSeconds: result.retryAfterSeconds }, 429);
    case "invalid":
      return c.json({ error: "invalid_credentials" }, 401);
  }
});
var requireSession = /* @__PURE__ */ __name(async (c, next) => {
  const session = await readSession(c.env, getCookie(c, SESSION_COOKIE));
  if (!session) return c.json({ error: "unauthenticated" }, 401);
  c.set("session", session);
  await next();
  return void 0;
}, "requireSession");
app.post("/api/v1/auth/logout", async (c) => {
  await logout(c.env, getCookie(c, SESSION_COOKIE));
  c.header("Set-Cookie", clearedSessionCookie());
  return c.json({ ok: true });
});
app.get("/api/v1/me", requireSession, async (c) => {
  const s = c.get("session");
  const user = await c.env.DB.prepare("SELECT id, display_name, timezone, currency, lenta_store_id, city FROM users WHERE id = ?1").bind(s.userId).first();
  return c.json({
    user: user && {
      id: user.id,
      displayName: user.display_name,
      timezone: user.timezone,
      currency: user.currency,
      lentaStoreId: user.lenta_store_id,
      city: user.city
    },
    sessionExpiresAt: s.expiresAt
  });
});
registerIngestRoutes(app, requireSession);
registerReceiptRoutes(app, requireSession);
registerCatalogRoutes(app, requireSession);
registerBudgetRoutes(app, requireSession);
registerRecipeRoutes(app, requireSession);
app.all("/api/*", (c) => c.json({ error: "not_found" }, 404));
app.all("*", async (c) => {
  const res = await c.env.ASSETS.fetch(c.req.raw);
  return new Response(res.body, res);
});
var index_default = {
  fetch: app.fetch
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
