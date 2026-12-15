import {
  Fault,
  VERSION,
  __commonJS,
  __toESM,
  canonical,
  clean,
  compact,
  date,
  defaultHome,
  ensure,
  envPath,
  exactPath,
  external_exports,
  failure,
  fromJson,
  id,
  inside,
  json,
  key,
  limit,
  now,
  optionalExecutable,
  parse,
  privateDir,
  resolveChild,
  sha,
  stable,
  stableFile,
  stamp,
  wait
} from "./lib/chunk-2MQR2FZN.mjs";

// node_modules/xmlchars/xml/1.0/ed5.js
var require_ed5 = __commonJS({
  "node_modules/xmlchars/xml/1.0/ed5.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.CHAR = "	\n\r -\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}";
    exports.S = " 	\r\n";
    exports.NAME_START_CHAR = ":A-Z_a-z\xC0-\xD6\xD8-\xF6\xF8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}";
    exports.NAME_CHAR = "-" + exports.NAME_START_CHAR + ".0-9\xB7\u0300-\u036F\u203F-\u2040";
    exports.CHAR_RE = new RegExp("^[" + exports.CHAR + "]$", "u");
    exports.S_RE = new RegExp("^[" + exports.S + "]+$", "u");
    exports.NAME_START_CHAR_RE = new RegExp("^[" + exports.NAME_START_CHAR + "]$", "u");
    exports.NAME_CHAR_RE = new RegExp("^[" + exports.NAME_CHAR + "]$", "u");
    exports.NAME_RE = new RegExp("^[" + exports.NAME_START_CHAR + "][" + exports.NAME_CHAR + "]*$", "u");
    exports.NMTOKEN_RE = new RegExp("^[" + exports.NAME_CHAR + "]+$", "u");
    var TAB = 9;
    var NL = 10;
    var CR = 13;
    var SPACE = 32;
    exports.S_LIST = [SPACE, NL, CR, TAB];
    function isChar(c) {
      return c >= SPACE && c <= 55295 || c === NL || c === CR || c === TAB || c >= 57344 && c <= 65533 || c >= 65536 && c <= 1114111;
    }
    exports.isChar = isChar;
    function isS(c) {
      return c === SPACE || c === NL || c === CR || c === TAB;
    }
    exports.isS = isS;
    function isNameStartChar(c) {
      return c >= 65 && c <= 90 || c >= 97 && c <= 122 || c === 58 || c === 95 || c === 8204 || c === 8205 || c >= 192 && c <= 214 || c >= 216 && c <= 246 || c >= 248 && c <= 767 || c >= 880 && c <= 893 || c >= 895 && c <= 8191 || c >= 8304 && c <= 8591 || c >= 11264 && c <= 12271 || c >= 12289 && c <= 55295 || c >= 63744 && c <= 64975 || c >= 65008 && c <= 65533 || c >= 65536 && c <= 983039;
    }
    exports.isNameStartChar = isNameStartChar;
    function isNameChar(c) {
      return isNameStartChar(c) || c >= 48 && c <= 57 || c === 45 || c === 46 || c === 183 || c >= 768 && c <= 879 || c >= 8255 && c <= 8256;
    }
    exports.isNameChar = isNameChar;
  }
});

// node_modules/xmlchars/xml/1.1/ed2.js
var require_ed2 = __commonJS({
  "node_modules/xmlchars/xml/1.1/ed2.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.CHAR = "-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}";
    exports.RESTRICTED_CHAR = "-\b\v\f-\x7F-\x84\x86-\x9F";
    exports.S = " 	\r\n";
    exports.NAME_START_CHAR = ":A-Z_a-z\xC0-\xD6\xD8-\xF6\xF8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}";
    exports.NAME_CHAR = "-" + exports.NAME_START_CHAR + ".0-9\xB7\u0300-\u036F\u203F-\u2040";
    exports.CHAR_RE = new RegExp("^[" + exports.CHAR + "]$", "u");
    exports.RESTRICTED_CHAR_RE = new RegExp("^[" + exports.RESTRICTED_CHAR + "]$", "u");
    exports.S_RE = new RegExp("^[" + exports.S + "]+$", "u");
    exports.NAME_START_CHAR_RE = new RegExp("^[" + exports.NAME_START_CHAR + "]$", "u");
    exports.NAME_CHAR_RE = new RegExp("^[" + exports.NAME_CHAR + "]$", "u");
    exports.NAME_RE = new RegExp("^[" + exports.NAME_START_CHAR + "][" + exports.NAME_CHAR + "]*$", "u");
    exports.NMTOKEN_RE = new RegExp("^[" + exports.NAME_CHAR + "]+$", "u");
    var TAB = 9;
    var NL = 10;
    var CR = 13;
    var SPACE = 32;
    exports.S_LIST = [SPACE, NL, CR, TAB];
    function isChar(c) {
      return c >= 1 && c <= 55295 || c >= 57344 && c <= 65533 || c >= 65536 && c <= 1114111;
    }
    exports.isChar = isChar;
    function isRestrictedChar(c) {
      return c >= 1 && c <= 8 || c === 11 || c === 12 || c >= 14 && c <= 31 || c >= 127 && c <= 132 || c >= 134 && c <= 159;
    }
    exports.isRestrictedChar = isRestrictedChar;
    function isCharAndNotRestricted(c) {
      return c === 9 || c === 10 || c === 13 || c > 31 && c < 127 || c === 133 || c > 159 && c <= 55295 || c >= 57344 && c <= 65533 || c >= 65536 && c <= 1114111;
    }
    exports.isCharAndNotRestricted = isCharAndNotRestricted;
    function isS(c) {
      return c === SPACE || c === NL || c === CR || c === TAB;
    }
    exports.isS = isS;
    function isNameStartChar(c) {
      return c >= 65 && c <= 90 || c >= 97 && c <= 122 || c === 58 || c === 95 || c === 8204 || c === 8205 || c >= 192 && c <= 214 || c >= 216 && c <= 246 || c >= 248 && c <= 767 || c >= 880 && c <= 893 || c >= 895 && c <= 8191 || c >= 8304 && c <= 8591 || c >= 11264 && c <= 12271 || c >= 12289 && c <= 55295 || c >= 63744 && c <= 64975 || c >= 65008 && c <= 65533 || c >= 65536 && c <= 983039;
    }
    exports.isNameStartChar = isNameStartChar;
    function isNameChar(c) {
      return isNameStartChar(c) || c >= 48 && c <= 57 || c === 45 || c === 46 || c === 183 || c >= 768 && c <= 879 || c >= 8255 && c <= 8256;
    }
    exports.isNameChar = isNameChar;
  }
});

// node_modules/xmlchars/xmlns/1.0/ed3.js
var require_ed3 = __commonJS({
  "node_modules/xmlchars/xmlns/1.0/ed3.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.NC_NAME_START_CHAR = "A-Z_a-z\xC0-\xD6\xD8-\xF6\xF8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}";
    exports.NC_NAME_CHAR = "-" + exports.NC_NAME_START_CHAR + ".0-9\xB7\u0300-\u036F\u203F-\u2040";
    exports.NC_NAME_START_CHAR_RE = new RegExp("^[" + exports.NC_NAME_START_CHAR + "]$", "u");
    exports.NC_NAME_CHAR_RE = new RegExp("^[" + exports.NC_NAME_CHAR + "]$", "u");
    exports.NC_NAME_RE = new RegExp("^[" + exports.NC_NAME_START_CHAR + "][" + exports.NC_NAME_CHAR + "]*$", "u");
    function isNCNameStartChar(c) {
      return c >= 65 && c <= 90 || c === 95 || c >= 97 && c <= 122 || c >= 192 && c <= 214 || c >= 216 && c <= 246 || c >= 248 && c <= 767 || c >= 880 && c <= 893 || c >= 895 && c <= 8191 || c >= 8204 && c <= 8205 || c >= 8304 && c <= 8591 || c >= 11264 && c <= 12271 || c >= 12289 && c <= 55295 || c >= 63744 && c <= 64975 || c >= 65008 && c <= 65533 || c >= 65536 && c <= 983039;
    }
    exports.isNCNameStartChar = isNCNameStartChar;
    function isNCNameChar(c) {
      return isNCNameStartChar(c) || (c === 45 || c === 46 || c >= 48 && c <= 57 || c === 183 || c >= 768 && c <= 879 || c >= 8255 && c <= 8256);
    }
    exports.isNCNameChar = isNCNameChar;
  }
});

// node_modules/saxes/saxes.js
var require_saxes = __commonJS({
  "node_modules/saxes/saxes.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.SaxesParser = exports.EVENTS = void 0;
    var ed5 = require_ed5();
    var ed2 = require_ed2();
    var NSed3 = require_ed3();
    var isS = ed5.isS;
    var isChar10 = ed5.isChar;
    var isNameStartChar = ed5.isNameStartChar;
    var isNameChar = ed5.isNameChar;
    var S_LIST = ed5.S_LIST;
    var NAME_RE = ed5.NAME_RE;
    var isChar11 = ed2.isChar;
    var isNCNameStartChar = NSed3.isNCNameStartChar;
    var isNCNameChar = NSed3.isNCNameChar;
    var NC_NAME_RE = NSed3.NC_NAME_RE;
    var XML_NAMESPACE = "http://www.w3.org/XML/1998/namespace";
    var XMLNS_NAMESPACE = "http://www.w3.org/2000/xmlns/";
    var rootNS = {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment
      __proto__: null,
      xml: XML_NAMESPACE,
      xmlns: XMLNS_NAMESPACE
    };
    var XML_ENTITIES = {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment
      __proto__: null,
      amp: "&",
      gt: ">",
      lt: "<",
      quot: '"',
      apos: "'"
    };
    var EOC = -1;
    var NL_LIKE = -2;
    var S_BEGIN = 0;
    var S_BEGIN_WHITESPACE = 1;
    var S_DOCTYPE = 2;
    var S_DOCTYPE_QUOTE = 3;
    var S_DTD = 4;
    var S_DTD_QUOTED = 5;
    var S_DTD_OPEN_WAKA = 6;
    var S_DTD_OPEN_WAKA_BANG = 7;
    var S_DTD_COMMENT = 8;
    var S_DTD_COMMENT_ENDING = 9;
    var S_DTD_COMMENT_ENDED = 10;
    var S_DTD_PI = 11;
    var S_DTD_PI_ENDING = 12;
    var S_TEXT = 13;
    var S_ENTITY = 14;
    var S_OPEN_WAKA = 15;
    var S_OPEN_WAKA_BANG = 16;
    var S_COMMENT = 17;
    var S_COMMENT_ENDING = 18;
    var S_COMMENT_ENDED = 19;
    var S_CDATA = 20;
    var S_CDATA_ENDING = 21;
    var S_CDATA_ENDING_2 = 22;
    var S_PI_FIRST_CHAR = 23;
    var S_PI_REST = 24;
    var S_PI_BODY = 25;
    var S_PI_ENDING = 26;
    var S_XML_DECL_NAME_START = 27;
    var S_XML_DECL_NAME = 28;
    var S_XML_DECL_EQ = 29;
    var S_XML_DECL_VALUE_START = 30;
    var S_XML_DECL_VALUE = 31;
    var S_XML_DECL_SEPARATOR = 32;
    var S_XML_DECL_ENDING = 33;
    var S_OPEN_TAG = 34;
    var S_OPEN_TAG_SLASH = 35;
    var S_ATTRIB = 36;
    var S_ATTRIB_NAME = 37;
    var S_ATTRIB_NAME_SAW_WHITE = 38;
    var S_ATTRIB_VALUE = 39;
    var S_ATTRIB_VALUE_QUOTED = 40;
    var S_ATTRIB_VALUE_CLOSED = 41;
    var S_ATTRIB_VALUE_UNQUOTED = 42;
    var S_CLOSE_TAG = 43;
    var S_CLOSE_TAG_SAW_WHITE = 44;
    var TAB = 9;
    var NL = 10;
    var CR = 13;
    var SPACE = 32;
    var BANG = 33;
    var DQUOTE = 34;
    var AMP = 38;
    var SQUOTE = 39;
    var MINUS = 45;
    var FORWARD_SLASH = 47;
    var SEMICOLON = 59;
    var LESS = 60;
    var EQUAL = 61;
    var GREATER = 62;
    var QUESTION = 63;
    var OPEN_BRACKET = 91;
    var CLOSE_BRACKET = 93;
    var NEL = 133;
    var LS = 8232;
    var isQuote = (c) => c === DQUOTE || c === SQUOTE;
    var QUOTES = [DQUOTE, SQUOTE];
    var DOCTYPE_TERMINATOR = [...QUOTES, OPEN_BRACKET, GREATER];
    var DTD_TERMINATOR = [...QUOTES, LESS, CLOSE_BRACKET];
    var XML_DECL_NAME_TERMINATOR = [EQUAL, QUESTION, ...S_LIST];
    var ATTRIB_VALUE_UNQUOTED_TERMINATOR = [...S_LIST, GREATER, AMP, LESS];
    function nsPairCheck(parser, prefix, uri) {
      switch (prefix) {
        case "xml":
          if (uri !== XML_NAMESPACE) {
            parser.fail(`xml prefix must be bound to ${XML_NAMESPACE}.`);
          }
          break;
        case "xmlns":
          if (uri !== XMLNS_NAMESPACE) {
            parser.fail(`xmlns prefix must be bound to ${XMLNS_NAMESPACE}.`);
          }
          break;
        default:
      }
      switch (uri) {
        case XMLNS_NAMESPACE:
          parser.fail(prefix === "" ? `the default namespace may not be set to ${uri}.` : `may not assign a prefix (even "xmlns") to the URI ${XMLNS_NAMESPACE}.`);
          break;
        case XML_NAMESPACE:
          switch (prefix) {
            case "xml":
              break;
            case "":
              parser.fail(`the default namespace may not be set to ${uri}.`);
              break;
            default:
              parser.fail("may not assign the xml namespace to another prefix.");
          }
          break;
        default:
      }
    }
    function nsMappingCheck(parser, mapping) {
      for (const local of Object.keys(mapping)) {
        nsPairCheck(parser, local, mapping[local]);
      }
    }
    var isNCName = (name) => NC_NAME_RE.test(name);
    var isName = (name) => NAME_RE.test(name);
    var FORBIDDEN_START = 0;
    var FORBIDDEN_BRACKET = 1;
    var FORBIDDEN_BRACKET_BRACKET = 2;
    exports.EVENTS = [
      "xmldecl",
      "text",
      "processinginstruction",
      "doctype",
      "comment",
      "opentagstart",
      "attribute",
      "opentag",
      "closetag",
      "cdata",
      "error",
      "end",
      "ready"
    ];
    var EVENT_NAME_TO_HANDLER_NAME = {
      xmldecl: "xmldeclHandler",
      text: "textHandler",
      processinginstruction: "piHandler",
      doctype: "doctypeHandler",
      comment: "commentHandler",
      opentagstart: "openTagStartHandler",
      attribute: "attributeHandler",
      opentag: "openTagHandler",
      closetag: "closeTagHandler",
      cdata: "cdataHandler",
      error: "errorHandler",
      end: "endHandler",
      ready: "readyHandler"
    };
    var SaxesParser2 = class {
      /**
       * @param opt The parser options.
       */
      constructor(opt) {
        this.opt = opt !== null && opt !== void 0 ? opt : {};
        this.fragmentOpt = !!this.opt.fragment;
        const xmlnsOpt = this.xmlnsOpt = !!this.opt.xmlns;
        this.trackPosition = this.opt.position !== false;
        this.fileName = this.opt.fileName;
        if (xmlnsOpt) {
          this.nameStartCheck = isNCNameStartChar;
          this.nameCheck = isNCNameChar;
          this.isName = isNCName;
          this.processAttribs = this.processAttribsNS;
          this.pushAttrib = this.pushAttribNS;
          this.ns = Object.assign({ __proto__: null }, rootNS);
          const additional = this.opt.additionalNamespaces;
          if (additional != null) {
            nsMappingCheck(this, additional);
            Object.assign(this.ns, additional);
          }
        } else {
          this.nameStartCheck = isNameStartChar;
          this.nameCheck = isNameChar;
          this.isName = isName;
          this.processAttribs = this.processAttribsPlain;
          this.pushAttrib = this.pushAttribPlain;
        }
        this.stateTable = [
          /* eslint-disable @typescript-eslint/unbound-method */
          this.sBegin,
          this.sBeginWhitespace,
          this.sDoctype,
          this.sDoctypeQuote,
          this.sDTD,
          this.sDTDQuoted,
          this.sDTDOpenWaka,
          this.sDTDOpenWakaBang,
          this.sDTDComment,
          this.sDTDCommentEnding,
          this.sDTDCommentEnded,
          this.sDTDPI,
          this.sDTDPIEnding,
          this.sText,
          this.sEntity,
          this.sOpenWaka,
          this.sOpenWakaBang,
          this.sComment,
          this.sCommentEnding,
          this.sCommentEnded,
          this.sCData,
          this.sCDataEnding,
          this.sCDataEnding2,
          this.sPIFirstChar,
          this.sPIRest,
          this.sPIBody,
          this.sPIEnding,
          this.sXMLDeclNameStart,
          this.sXMLDeclName,
          this.sXMLDeclEq,
          this.sXMLDeclValueStart,
          this.sXMLDeclValue,
          this.sXMLDeclSeparator,
          this.sXMLDeclEnding,
          this.sOpenTag,
          this.sOpenTagSlash,
          this.sAttrib,
          this.sAttribName,
          this.sAttribNameSawWhite,
          this.sAttribValue,
          this.sAttribValueQuoted,
          this.sAttribValueClosed,
          this.sAttribValueUnquoted,
          this.sCloseTag,
          this.sCloseTagSawWhite
          /* eslint-enable @typescript-eslint/unbound-method */
        ];
        this._init();
      }
      /**
       * Indicates whether or not the parser is closed. If ``true``, wait for
       * the ``ready`` event to write again.
       */
      get closed() {
        return this._closed;
      }
      _init() {
        var _a2;
        this.openWakaBang = "";
        this.text = "";
        this.name = "";
        this.piTarget = "";
        this.entity = "";
        this.q = null;
        this.tags = [];
        this.tag = null;
        this.topNS = null;
        this.chunk = "";
        this.chunkPosition = 0;
        this.i = 0;
        this.prevI = 0;
        this.carriedFromPrevious = void 0;
        this.forbiddenState = FORBIDDEN_START;
        this.attribList = [];
        const { fragmentOpt } = this;
        this.state = fragmentOpt ? S_TEXT : S_BEGIN;
        this.reportedTextBeforeRoot = this.reportedTextAfterRoot = this.closedRoot = this.sawRoot = fragmentOpt;
        this.xmlDeclPossible = !fragmentOpt;
        this.xmlDeclExpects = ["version"];
        this.entityReturnState = void 0;
        let { defaultXMLVersion } = this.opt;
        if (defaultXMLVersion === void 0) {
          if (this.opt.forceXMLVersion === true) {
            throw new Error("forceXMLVersion set but defaultXMLVersion is not set");
          }
          defaultXMLVersion = "1.0";
        }
        this.setXMLVersion(defaultXMLVersion);
        this.positionAtNewLine = 0;
        this.doctype = false;
        this._closed = false;
        this.xmlDecl = {
          version: void 0,
          encoding: void 0,
          standalone: void 0
        };
        this.line = 1;
        this.column = 0;
        this.ENTITIES = Object.create(XML_ENTITIES);
        (_a2 = this.readyHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this);
      }
      /**
       * The stream position the parser is currently looking at. This field is
       * zero-based.
       *
       * This field is not based on counting Unicode characters but is to be
       * interpreted as a plain index into a JavaScript string.
       */
      get position() {
        return this.chunkPosition + this.i;
      }
      /**
       * The column number of the next character to be read by the parser.  *
       * This field is zero-based. (The first column in a line is 0.)
       *
       * This field reports the index at which the next character would be in the
       * line if the line were represented as a JavaScript string.  Note that this
       * *can* be different to a count based on the number of *Unicode characters*
       * due to how JavaScript handles astral plane characters.
       *
       * See [[column]] for a number that corresponds to a count of Unicode
       * characters.
       */
      get columnIndex() {
        return this.position - this.positionAtNewLine;
      }
      /**
       * Set an event listener on an event. The parser supports one handler per
       * event type. If you try to set an event handler over an existing handler,
       * the old handler is silently overwritten.
       *
       * @param name The event to listen to.
       *
       * @param handler The handler to set.
       */
      on(name, handler) {
        this[EVENT_NAME_TO_HANDLER_NAME[name]] = handler;
      }
      /**
       * Unset an event handler.
       *
       * @parma name The event to stop listening to.
       */
      off(name) {
        this[EVENT_NAME_TO_HANDLER_NAME[name]] = void 0;
      }
      /**
       * Make an error object. The error object will have a message that contains
       * the ``fileName`` option passed at the creation of the parser. If position
       * tracking was turned on, it will also have line and column number
       * information.
       *
       * @param message The message describing the error to report.
       *
       * @returns An error object with a properly formatted message.
       */
      makeError(message) {
        var _a2;
        let msg = (_a2 = this.fileName) !== null && _a2 !== void 0 ? _a2 : "";
        if (this.trackPosition) {
          if (msg.length > 0) {
            msg += ":";
          }
          msg += `${this.line}:${this.column}`;
        }
        if (msg.length > 0) {
          msg += ": ";
        }
        return new Error(msg + message);
      }
      /**
       * Report a parsing error. This method is made public so that client code may
       * check for issues that are outside the scope of this project and can report
       * errors.
       *
       * @param message The error to report.
       *
       * @returns this
       */
      fail(message) {
        const err2 = this.makeError(message);
        const handler = this.errorHandler;
        if (handler === void 0) {
          throw err2;
        } else {
          handler(err2);
        }
        return this;
      }
      /**
       * Write a XML data to the parser.
       *
       * @param chunk The XML data to write.
       *
       * @returns this
       */
      // We do need object for the type here. Yes, it often causes problems
      // but not in this case.
      write(chunk) {
        if (this.closed) {
          return this.fail("cannot write after close; assign an onready handler.");
        }
        let end = false;
        if (chunk === null) {
          end = true;
          chunk = "";
        } else if (typeof chunk === "object") {
          chunk = chunk.toString();
        }
        if (this.carriedFromPrevious !== void 0) {
          chunk = `${this.carriedFromPrevious}${chunk}`;
          this.carriedFromPrevious = void 0;
        }
        let limit2 = chunk.length;
        const lastCode = chunk.charCodeAt(limit2 - 1);
        if (!end && // A trailing CR or surrogate must be carried over to the next
        // chunk.
        (lastCode === CR || lastCode >= 55296 && lastCode <= 56319)) {
          this.carriedFromPrevious = chunk[limit2 - 1];
          limit2--;
          chunk = chunk.slice(0, limit2);
        }
        const { stateTable } = this;
        this.chunk = chunk;
        this.i = 0;
        while (this.i < limit2) {
          stateTable[this.state].call(this);
        }
        this.chunkPosition += limit2;
        return end ? this.end() : this;
      }
      /**
       * Close the current stream. Perform final well-formedness checks and reset
       * the parser tstate.
       *
       * @returns this
       */
      close() {
        return this.write(null);
      }
      /**
       * Get a single code point out of the current chunk. This updates the current
       * position if we do position tracking.
       *
       * This is the algorithm to use for XML 1.0.
       *
       * @returns The character read.
       */
      getCode10() {
        const { chunk, i: i2 } = this;
        this.prevI = i2;
        this.i = i2 + 1;
        if (i2 >= chunk.length) {
          return EOC;
        }
        const code = chunk.charCodeAt(i2);
        this.column++;
        if (code < 55296) {
          if (code >= SPACE || code === TAB) {
            return code;
          }
          switch (code) {
            case NL:
              this.line++;
              this.column = 0;
              this.positionAtNewLine = this.position;
              return NL;
            case CR:
              if (chunk.charCodeAt(i2 + 1) === NL) {
                this.i = i2 + 2;
              }
              this.line++;
              this.column = 0;
              this.positionAtNewLine = this.position;
              return NL_LIKE;
            default:
              this.fail("disallowed character.");
              return code;
          }
        }
        if (code > 56319) {
          if (!(code >= 57344 && code <= 65533)) {
            this.fail("disallowed character.");
          }
          return code;
        }
        const final = 65536 + (code - 55296) * 1024 + (chunk.charCodeAt(i2 + 1) - 56320);
        this.i = i2 + 2;
        if (final > 1114111) {
          this.fail("disallowed character.");
        }
        return final;
      }
      /**
       * Get a single code point out of the current chunk. This updates the current
       * position if we do position tracking.
       *
       * This is the algorithm to use for XML 1.1.
       *
       * @returns {number} The character read.
       */
      getCode11() {
        const { chunk, i: i2 } = this;
        this.prevI = i2;
        this.i = i2 + 1;
        if (i2 >= chunk.length) {
          return EOC;
        }
        const code = chunk.charCodeAt(i2);
        this.column++;
        if (code < 55296) {
          if (code > 31 && code < 127 || code > 159 && code !== LS || code === TAB) {
            return code;
          }
          switch (code) {
            case NL:
              this.line++;
              this.column = 0;
              this.positionAtNewLine = this.position;
              return NL;
            case CR: {
              const next = chunk.charCodeAt(i2 + 1);
              if (next === NL || next === NEL) {
                this.i = i2 + 2;
              }
            }
            /* yes, fall through */
            case NEL:
            // 0x85
            case LS:
              this.line++;
              this.column = 0;
              this.positionAtNewLine = this.position;
              return NL_LIKE;
            default:
              this.fail("disallowed character.");
              return code;
          }
        }
        if (code > 56319) {
          if (!(code >= 57344 && code <= 65533)) {
            this.fail("disallowed character.");
          }
          return code;
        }
        const final = 65536 + (code - 55296) * 1024 + (chunk.charCodeAt(i2 + 1) - 56320);
        this.i = i2 + 2;
        if (final > 1114111) {
          this.fail("disallowed character.");
        }
        return final;
      }
      /**
       * Like ``getCode`` but with the return value normalized so that ``NL`` is
       * returned for ``NL_LIKE``.
       */
      getCodeNorm() {
        const c = this.getCode();
        return c === NL_LIKE ? NL : c;
      }
      unget() {
        this.i = this.prevI;
        this.column--;
      }
      /**
       * Capture characters into a buffer until encountering one of a set of
       * characters.
       *
       * @param chars An array of codepoints. Encountering a character in the array
       * ends the capture. (``chars`` may safely contain ``NL``.)
       *
       * @return The character code that made the capture end, or ``EOC`` if we hit
       * the end of the chunk. The return value cannot be NL_LIKE: NL is returned
       * instead.
       */
      captureTo(chars) {
        let { i: start } = this;
        const { chunk } = this;
        while (true) {
          const c = this.getCode();
          const isNLLike = c === NL_LIKE;
          const final = isNLLike ? NL : c;
          if (final === EOC || chars.includes(final)) {
            this.text += chunk.slice(start, this.prevI);
            return final;
          }
          if (isNLLike) {
            this.text += `${chunk.slice(start, this.prevI)}
`;
            start = this.i;
          }
        }
      }
      /**
       * Capture characters into a buffer until encountering a character.
       *
       * @param char The codepoint that ends the capture. **NOTE ``char`` MAY NOT
       * CONTAIN ``NL``.** Passing ``NL`` will result in buggy behavior.
       *
       * @return ``true`` if we ran into the character. Otherwise, we ran into the
       * end of the current chunk.
       */
      captureToChar(char) {
        let { i: start } = this;
        const { chunk } = this;
        while (true) {
          let c = this.getCode();
          switch (c) {
            case NL_LIKE:
              this.text += `${chunk.slice(start, this.prevI)}
`;
              start = this.i;
              c = NL;
              break;
            case EOC:
              this.text += chunk.slice(start);
              return false;
            default:
          }
          if (c === char) {
            this.text += chunk.slice(start, this.prevI);
            return true;
          }
        }
      }
      /**
       * Capture characters that satisfy ``isNameChar`` into the ``name`` field of
       * this parser.
       *
       * @return The character code that made the test fail, or ``EOC`` if we hit
       * the end of the chunk. The return value cannot be NL_LIKE: NL is returned
       * instead.
       */
      captureNameChars() {
        const { chunk, i: start } = this;
        while (true) {
          const c = this.getCode();
          if (c === EOC) {
            this.name += chunk.slice(start);
            return EOC;
          }
          if (!isNameChar(c)) {
            this.name += chunk.slice(start, this.prevI);
            return c === NL_LIKE ? NL : c;
          }
        }
      }
      /**
       * Skip white spaces.
       *
       * @return The character that ended the skip, or ``EOC`` if we hit
       * the end of the chunk. The return value cannot be NL_LIKE: NL is returned
       * instead.
       */
      skipSpaces() {
        while (true) {
          const c = this.getCodeNorm();
          if (c === EOC || !isS(c)) {
            return c;
          }
        }
      }
      setXMLVersion(version) {
        this.currentXMLVersion = version;
        if (version === "1.0") {
          this.isChar = isChar10;
          this.getCode = this.getCode10;
        } else {
          this.isChar = isChar11;
          this.getCode = this.getCode11;
        }
      }
      // STATE ENGINE METHODS
      // This needs to be a state separate from S_BEGIN_WHITESPACE because we want
      // to be sure never to come back to this state later.
      sBegin() {
        if (this.chunk.charCodeAt(0) === 65279) {
          this.i++;
          this.column++;
        }
        this.state = S_BEGIN_WHITESPACE;
      }
      sBeginWhitespace() {
        const iBefore = this.i;
        const c = this.skipSpaces();
        if (this.prevI !== iBefore) {
          this.xmlDeclPossible = false;
        }
        switch (c) {
          case LESS:
            this.state = S_OPEN_WAKA;
            if (this.text.length !== 0) {
              throw new Error("no-empty text at start");
            }
            break;
          case EOC:
            break;
          default:
            this.unget();
            this.state = S_TEXT;
            this.xmlDeclPossible = false;
        }
      }
      sDoctype() {
        var _a2;
        const c = this.captureTo(DOCTYPE_TERMINATOR);
        switch (c) {
          case GREATER: {
            (_a2 = this.doctypeHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this, this.text);
            this.text = "";
            this.state = S_TEXT;
            this.doctype = true;
            break;
          }
          case EOC:
            break;
          default:
            this.text += String.fromCodePoint(c);
            if (c === OPEN_BRACKET) {
              this.state = S_DTD;
            } else if (isQuote(c)) {
              this.state = S_DOCTYPE_QUOTE;
              this.q = c;
            }
        }
      }
      sDoctypeQuote() {
        const q = this.q;
        if (this.captureToChar(q)) {
          this.text += String.fromCodePoint(q);
          this.q = null;
          this.state = S_DOCTYPE;
        }
      }
      sDTD() {
        const c = this.captureTo(DTD_TERMINATOR);
        if (c === EOC) {
          return;
        }
        this.text += String.fromCodePoint(c);
        if (c === CLOSE_BRACKET) {
          this.state = S_DOCTYPE;
        } else if (c === LESS) {
          this.state = S_DTD_OPEN_WAKA;
        } else if (isQuote(c)) {
          this.state = S_DTD_QUOTED;
          this.q = c;
        }
      }
      sDTDQuoted() {
        const q = this.q;
        if (this.captureToChar(q)) {
          this.text += String.fromCodePoint(q);
          this.state = S_DTD;
          this.q = null;
        }
      }
      sDTDOpenWaka() {
        const c = this.getCodeNorm();
        this.text += String.fromCodePoint(c);
        switch (c) {
          case BANG:
            this.state = S_DTD_OPEN_WAKA_BANG;
            this.openWakaBang = "";
            break;
          case QUESTION:
            this.state = S_DTD_PI;
            break;
          default:
            this.state = S_DTD;
        }
      }
      sDTDOpenWakaBang() {
        const char = String.fromCodePoint(this.getCodeNorm());
        const owb = this.openWakaBang += char;
        this.text += char;
        if (owb !== "-") {
          this.state = owb === "--" ? S_DTD_COMMENT : S_DTD;
          this.openWakaBang = "";
        }
      }
      sDTDComment() {
        if (this.captureToChar(MINUS)) {
          this.text += "-";
          this.state = S_DTD_COMMENT_ENDING;
        }
      }
      sDTDCommentEnding() {
        const c = this.getCodeNorm();
        this.text += String.fromCodePoint(c);
        this.state = c === MINUS ? S_DTD_COMMENT_ENDED : S_DTD_COMMENT;
      }
      sDTDCommentEnded() {
        const c = this.getCodeNorm();
        this.text += String.fromCodePoint(c);
        if (c === GREATER) {
          this.state = S_DTD;
        } else {
          this.fail("malformed comment.");
          this.state = S_DTD_COMMENT;
        }
      }
      sDTDPI() {
        if (this.captureToChar(QUESTION)) {
          this.text += "?";
          this.state = S_DTD_PI_ENDING;
        }
      }
      sDTDPIEnding() {
        const c = this.getCodeNorm();
        this.text += String.fromCodePoint(c);
        if (c === GREATER) {
          this.state = S_DTD;
        }
      }
      sText() {
        if (this.tags.length !== 0) {
          this.handleTextInRoot();
        } else {
          this.handleTextOutsideRoot();
        }
      }
      sEntity() {
        let { i: start } = this;
        const { chunk } = this;
        loop:
          while (true) {
            switch (this.getCode()) {
              case NL_LIKE:
                this.entity += `${chunk.slice(start, this.prevI)}
`;
                start = this.i;
                break;
              case SEMICOLON: {
                const { entityReturnState } = this;
                const entity = this.entity + chunk.slice(start, this.prevI);
                this.state = entityReturnState;
                let parsed;
                if (entity === "") {
                  this.fail("empty entity name.");
                  parsed = "&;";
                } else {
                  parsed = this.parseEntity(entity);
                  this.entity = "";
                }
                if (entityReturnState !== S_TEXT || this.textHandler !== void 0) {
                  this.text += parsed;
                }
                break loop;
              }
              case EOC:
                this.entity += chunk.slice(start);
                break loop;
              default:
            }
          }
      }
      sOpenWaka() {
        const c = this.getCode();
        if (isNameStartChar(c)) {
          this.state = S_OPEN_TAG;
          this.unget();
          this.xmlDeclPossible = false;
        } else {
          switch (c) {
            case FORWARD_SLASH:
              this.state = S_CLOSE_TAG;
              this.xmlDeclPossible = false;
              break;
            case BANG:
              this.state = S_OPEN_WAKA_BANG;
              this.openWakaBang = "";
              this.xmlDeclPossible = false;
              break;
            case QUESTION:
              this.state = S_PI_FIRST_CHAR;
              break;
            default:
              this.fail("disallowed character in tag name");
              this.state = S_TEXT;
              this.xmlDeclPossible = false;
          }
        }
      }
      sOpenWakaBang() {
        this.openWakaBang += String.fromCodePoint(this.getCodeNorm());
        switch (this.openWakaBang) {
          case "[CDATA[":
            if (!this.sawRoot && !this.reportedTextBeforeRoot) {
              this.fail("text data outside of root node.");
              this.reportedTextBeforeRoot = true;
            }
            if (this.closedRoot && !this.reportedTextAfterRoot) {
              this.fail("text data outside of root node.");
              this.reportedTextAfterRoot = true;
            }
            this.state = S_CDATA;
            this.openWakaBang = "";
            break;
          case "--":
            this.state = S_COMMENT;
            this.openWakaBang = "";
            break;
          case "DOCTYPE":
            this.state = S_DOCTYPE;
            if (this.doctype || this.sawRoot) {
              this.fail("inappropriately located doctype declaration.");
            }
            this.openWakaBang = "";
            break;
          default:
            if (this.openWakaBang.length >= 7) {
              this.fail("incorrect syntax.");
            }
        }
      }
      sComment() {
        if (this.captureToChar(MINUS)) {
          this.state = S_COMMENT_ENDING;
        }
      }
      sCommentEnding() {
        var _a2;
        const c = this.getCodeNorm();
        if (c === MINUS) {
          this.state = S_COMMENT_ENDED;
          (_a2 = this.commentHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this, this.text);
          this.text = "";
        } else {
          this.text += `-${String.fromCodePoint(c)}`;
          this.state = S_COMMENT;
        }
      }
      sCommentEnded() {
        const c = this.getCodeNorm();
        if (c !== GREATER) {
          this.fail("malformed comment.");
          this.text += `--${String.fromCodePoint(c)}`;
          this.state = S_COMMENT;
        } else {
          this.state = S_TEXT;
        }
      }
      sCData() {
        if (this.captureToChar(CLOSE_BRACKET)) {
          this.state = S_CDATA_ENDING;
        }
      }
      sCDataEnding() {
        const c = this.getCodeNorm();
        if (c === CLOSE_BRACKET) {
          this.state = S_CDATA_ENDING_2;
        } else {
          this.text += `]${String.fromCodePoint(c)}`;
          this.state = S_CDATA;
        }
      }
      sCDataEnding2() {
        var _a2;
        const c = this.getCodeNorm();
        switch (c) {
          case GREATER: {
            (_a2 = this.cdataHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this, this.text);
            this.text = "";
            this.state = S_TEXT;
            break;
          }
          case CLOSE_BRACKET:
            this.text += "]";
            break;
          default:
            this.text += `]]${String.fromCodePoint(c)}`;
            this.state = S_CDATA;
        }
      }
      // We need this separate state to check the first character fo the pi target
      // with this.nameStartCheck which allows less characters than this.nameCheck.
      sPIFirstChar() {
        const c = this.getCodeNorm();
        if (this.nameStartCheck(c)) {
          this.piTarget += String.fromCodePoint(c);
          this.state = S_PI_REST;
        } else if (c === QUESTION || isS(c)) {
          this.fail("processing instruction without a target.");
          this.state = c === QUESTION ? S_PI_ENDING : S_PI_BODY;
        } else {
          this.fail("disallowed character in processing instruction name.");
          this.piTarget += String.fromCodePoint(c);
          this.state = S_PI_REST;
        }
      }
      sPIRest() {
        const { chunk, i: start } = this;
        while (true) {
          const c = this.getCodeNorm();
          if (c === EOC) {
            this.piTarget += chunk.slice(start);
            return;
          }
          if (!this.nameCheck(c)) {
            this.piTarget += chunk.slice(start, this.prevI);
            const isQuestion = c === QUESTION;
            if (isQuestion || isS(c)) {
              if (this.piTarget === "xml") {
                if (!this.xmlDeclPossible) {
                  this.fail("an XML declaration must be at the start of the document.");
                }
                this.state = isQuestion ? S_XML_DECL_ENDING : S_XML_DECL_NAME_START;
              } else {
                this.state = isQuestion ? S_PI_ENDING : S_PI_BODY;
              }
            } else {
              this.fail("disallowed character in processing instruction name.");
              this.piTarget += String.fromCodePoint(c);
            }
            break;
          }
        }
      }
      sPIBody() {
        if (this.text.length === 0) {
          const c = this.getCodeNorm();
          if (c === QUESTION) {
            this.state = S_PI_ENDING;
          } else if (!isS(c)) {
            this.text = String.fromCodePoint(c);
          }
        } else if (this.captureToChar(QUESTION)) {
          this.state = S_PI_ENDING;
        }
      }
      sPIEnding() {
        var _a2;
        const c = this.getCodeNorm();
        if (c === GREATER) {
          const { piTarget } = this;
          if (piTarget.toLowerCase() === "xml") {
            this.fail("the XML declaration must appear at the start of the document.");
          }
          (_a2 = this.piHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this, {
            target: piTarget,
            body: this.text
          });
          this.piTarget = this.text = "";
          this.state = S_TEXT;
        } else if (c === QUESTION) {
          this.text += "?";
        } else {
          this.text += `?${String.fromCodePoint(c)}`;
          this.state = S_PI_BODY;
        }
        this.xmlDeclPossible = false;
      }
      sXMLDeclNameStart() {
        const c = this.skipSpaces();
        if (c === QUESTION) {
          this.state = S_XML_DECL_ENDING;
          return;
        }
        if (c !== EOC) {
          this.state = S_XML_DECL_NAME;
          this.name = String.fromCodePoint(c);
        }
      }
      sXMLDeclName() {
        const c = this.captureTo(XML_DECL_NAME_TERMINATOR);
        if (c === QUESTION) {
          this.state = S_XML_DECL_ENDING;
          this.name += this.text;
          this.text = "";
          this.fail("XML declaration is incomplete.");
          return;
        }
        if (!(isS(c) || c === EQUAL)) {
          return;
        }
        this.name += this.text;
        this.text = "";
        if (!this.xmlDeclExpects.includes(this.name)) {
          switch (this.name.length) {
            case 0:
              this.fail("did not expect any more name/value pairs.");
              break;
            case 1:
              this.fail(`expected the name ${this.xmlDeclExpects[0]}.`);
              break;
            default:
              this.fail(`expected one of ${this.xmlDeclExpects.join(", ")}`);
          }
        }
        this.state = c === EQUAL ? S_XML_DECL_VALUE_START : S_XML_DECL_EQ;
      }
      sXMLDeclEq() {
        const c = this.getCodeNorm();
        if (c === QUESTION) {
          this.state = S_XML_DECL_ENDING;
          this.fail("XML declaration is incomplete.");
          return;
        }
        if (isS(c)) {
          return;
        }
        if (c !== EQUAL) {
          this.fail("value required.");
        }
        this.state = S_XML_DECL_VALUE_START;
      }
      sXMLDeclValueStart() {
        const c = this.getCodeNorm();
        if (c === QUESTION) {
          this.state = S_XML_DECL_ENDING;
          this.fail("XML declaration is incomplete.");
          return;
        }
        if (isS(c)) {
          return;
        }
        if (!isQuote(c)) {
          this.fail("value must be quoted.");
          this.q = SPACE;
        } else {
          this.q = c;
        }
        this.state = S_XML_DECL_VALUE;
      }
      sXMLDeclValue() {
        const c = this.captureTo([this.q, QUESTION]);
        if (c === QUESTION) {
          this.state = S_XML_DECL_ENDING;
          this.text = "";
          this.fail("XML declaration is incomplete.");
          return;
        }
        if (c === EOC) {
          return;
        }
        const value = this.text;
        this.text = "";
        switch (this.name) {
          case "version": {
            this.xmlDeclExpects = ["encoding", "standalone"];
            const version = value;
            this.xmlDecl.version = version;
            if (!/^1\.[0-9]+$/.test(version)) {
              this.fail("version number must match /^1\\.[0-9]+$/.");
            } else if (!this.opt.forceXMLVersion) {
              this.setXMLVersion(version);
            }
            break;
          }
          case "encoding":
            if (!/^[A-Za-z][A-Za-z0-9._-]*$/.test(value)) {
              this.fail("encoding value must match /^[A-Za-z0-9][A-Za-z0-9._-]*$/.");
            }
            this.xmlDeclExpects = ["standalone"];
            this.xmlDecl.encoding = value;
            break;
          case "standalone":
            if (value !== "yes" && value !== "no") {
              this.fail('standalone value must match "yes" or "no".');
            }
            this.xmlDeclExpects = [];
            this.xmlDecl.standalone = value;
            break;
          default:
        }
        this.name = "";
        this.state = S_XML_DECL_SEPARATOR;
      }
      sXMLDeclSeparator() {
        const c = this.getCodeNorm();
        if (c === QUESTION) {
          this.state = S_XML_DECL_ENDING;
          return;
        }
        if (!isS(c)) {
          this.fail("whitespace required.");
          this.unget();
        }
        this.state = S_XML_DECL_NAME_START;
      }
      sXMLDeclEnding() {
        var _a2;
        const c = this.getCodeNorm();
        if (c === GREATER) {
          if (this.piTarget !== "xml") {
            this.fail("processing instructions are not allowed before root.");
          } else if (this.name !== "version" && this.xmlDeclExpects.includes("version")) {
            this.fail("XML declaration must contain a version.");
          }
          (_a2 = this.xmldeclHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this, this.xmlDecl);
          this.name = "";
          this.piTarget = this.text = "";
          this.state = S_TEXT;
        } else {
          this.fail("The character ? is disallowed anywhere in XML declarations.");
        }
        this.xmlDeclPossible = false;
      }
      sOpenTag() {
        var _a2;
        const c = this.captureNameChars();
        if (c === EOC) {
          return;
        }
        const tag = this.tag = {
          name: this.name,
          attributes: /* @__PURE__ */ Object.create(null)
        };
        this.name = "";
        if (this.xmlnsOpt) {
          this.topNS = tag.ns = /* @__PURE__ */ Object.create(null);
        }
        (_a2 = this.openTagStartHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this, tag);
        this.sawRoot = true;
        if (!this.fragmentOpt && this.closedRoot) {
          this.fail("documents may contain only one root.");
        }
        switch (c) {
          case GREATER:
            this.openTag();
            break;
          case FORWARD_SLASH:
            this.state = S_OPEN_TAG_SLASH;
            break;
          default:
            if (!isS(c)) {
              this.fail("disallowed character in tag name.");
            }
            this.state = S_ATTRIB;
        }
      }
      sOpenTagSlash() {
        if (this.getCode() === GREATER) {
          this.openSelfClosingTag();
        } else {
          this.fail("forward-slash in opening tag not followed by >.");
          this.state = S_ATTRIB;
        }
      }
      sAttrib() {
        const c = this.skipSpaces();
        if (c === EOC) {
          return;
        }
        if (isNameStartChar(c)) {
          this.unget();
          this.state = S_ATTRIB_NAME;
        } else if (c === GREATER) {
          this.openTag();
        } else if (c === FORWARD_SLASH) {
          this.state = S_OPEN_TAG_SLASH;
        } else {
          this.fail("disallowed character in attribute name.");
        }
      }
      sAttribName() {
        const c = this.captureNameChars();
        if (c === EQUAL) {
          this.state = S_ATTRIB_VALUE;
        } else if (isS(c)) {
          this.state = S_ATTRIB_NAME_SAW_WHITE;
        } else if (c === GREATER) {
          this.fail("attribute without value.");
          this.pushAttrib(this.name, this.name);
          this.name = this.text = "";
          this.openTag();
        } else if (c !== EOC) {
          this.fail("disallowed character in attribute name.");
        }
      }
      sAttribNameSawWhite() {
        const c = this.skipSpaces();
        switch (c) {
          case EOC:
            return;
          case EQUAL:
            this.state = S_ATTRIB_VALUE;
            break;
          default:
            this.fail("attribute without value.");
            this.text = "";
            this.name = "";
            if (c === GREATER) {
              this.openTag();
            } else if (isNameStartChar(c)) {
              this.unget();
              this.state = S_ATTRIB_NAME;
            } else {
              this.fail("disallowed character in attribute name.");
              this.state = S_ATTRIB;
            }
        }
      }
      sAttribValue() {
        const c = this.getCodeNorm();
        if (isQuote(c)) {
          this.q = c;
          this.state = S_ATTRIB_VALUE_QUOTED;
        } else if (!isS(c)) {
          this.fail("unquoted attribute value.");
          this.state = S_ATTRIB_VALUE_UNQUOTED;
          this.unget();
        }
      }
      sAttribValueQuoted() {
        const { q, chunk } = this;
        let { i: start } = this;
        while (true) {
          switch (this.getCode()) {
            case q:
              this.pushAttrib(this.name, this.text + chunk.slice(start, this.prevI));
              this.name = this.text = "";
              this.q = null;
              this.state = S_ATTRIB_VALUE_CLOSED;
              return;
            case AMP:
              this.text += chunk.slice(start, this.prevI);
              this.state = S_ENTITY;
              this.entityReturnState = S_ATTRIB_VALUE_QUOTED;
              return;
            case NL:
            case NL_LIKE:
            case TAB:
              this.text += `${chunk.slice(start, this.prevI)} `;
              start = this.i;
              break;
            case LESS:
              this.text += chunk.slice(start, this.prevI);
              this.fail("disallowed character.");
              return;
            case EOC:
              this.text += chunk.slice(start);
              return;
            default:
          }
        }
      }
      sAttribValueClosed() {
        const c = this.getCodeNorm();
        if (isS(c)) {
          this.state = S_ATTRIB;
        } else if (c === GREATER) {
          this.openTag();
        } else if (c === FORWARD_SLASH) {
          this.state = S_OPEN_TAG_SLASH;
        } else if (isNameStartChar(c)) {
          this.fail("no whitespace between attributes.");
          this.unget();
          this.state = S_ATTRIB_NAME;
        } else {
          this.fail("disallowed character in attribute name.");
        }
      }
      sAttribValueUnquoted() {
        const c = this.captureTo(ATTRIB_VALUE_UNQUOTED_TERMINATOR);
        switch (c) {
          case AMP:
            this.state = S_ENTITY;
            this.entityReturnState = S_ATTRIB_VALUE_UNQUOTED;
            break;
          case LESS:
            this.fail("disallowed character.");
            break;
          case EOC:
            break;
          default:
            if (this.text.includes("]]>")) {
              this.fail('the string "]]>" is disallowed in char data.');
            }
            this.pushAttrib(this.name, this.text);
            this.name = this.text = "";
            if (c === GREATER) {
              this.openTag();
            } else {
              this.state = S_ATTRIB;
            }
        }
      }
      sCloseTag() {
        const c = this.captureNameChars();
        if (c === GREATER) {
          this.closeTag();
        } else if (isS(c)) {
          this.state = S_CLOSE_TAG_SAW_WHITE;
        } else if (c !== EOC) {
          this.fail("disallowed character in closing tag.");
        }
      }
      sCloseTagSawWhite() {
        switch (this.skipSpaces()) {
          case GREATER:
            this.closeTag();
            break;
          case EOC:
            break;
          default:
            this.fail("disallowed character in closing tag.");
        }
      }
      // END OF STATE ENGINE METHODS
      handleTextInRoot() {
        let { i: start, forbiddenState } = this;
        const { chunk, textHandler: handler } = this;
        scanLoop:
          while (true) {
            switch (this.getCode()) {
              case LESS: {
                this.state = S_OPEN_WAKA;
                if (handler !== void 0) {
                  const { text: text2 } = this;
                  const slice = chunk.slice(start, this.prevI);
                  if (text2.length !== 0) {
                    handler(text2 + slice);
                    this.text = "";
                  } else if (slice.length !== 0) {
                    handler(slice);
                  }
                }
                forbiddenState = FORBIDDEN_START;
                break scanLoop;
              }
              case AMP:
                this.state = S_ENTITY;
                this.entityReturnState = S_TEXT;
                if (handler !== void 0) {
                  this.text += chunk.slice(start, this.prevI);
                }
                forbiddenState = FORBIDDEN_START;
                break scanLoop;
              case CLOSE_BRACKET:
                switch (forbiddenState) {
                  case FORBIDDEN_START:
                    forbiddenState = FORBIDDEN_BRACKET;
                    break;
                  case FORBIDDEN_BRACKET:
                    forbiddenState = FORBIDDEN_BRACKET_BRACKET;
                    break;
                  case FORBIDDEN_BRACKET_BRACKET:
                    break;
                  default:
                    throw new Error("impossible state");
                }
                break;
              case GREATER:
                if (forbiddenState === FORBIDDEN_BRACKET_BRACKET) {
                  this.fail('the string "]]>" is disallowed in char data.');
                }
                forbiddenState = FORBIDDEN_START;
                break;
              case NL_LIKE:
                if (handler !== void 0) {
                  this.text += `${chunk.slice(start, this.prevI)}
`;
                }
                start = this.i;
                forbiddenState = FORBIDDEN_START;
                break;
              case EOC:
                if (handler !== void 0) {
                  this.text += chunk.slice(start);
                }
                break scanLoop;
              default:
                forbiddenState = FORBIDDEN_START;
            }
          }
        this.forbiddenState = forbiddenState;
      }
      handleTextOutsideRoot() {
        let { i: start } = this;
        const { chunk, textHandler: handler } = this;
        let nonSpace = false;
        outRootLoop:
          while (true) {
            const code = this.getCode();
            switch (code) {
              case LESS: {
                this.state = S_OPEN_WAKA;
                if (handler !== void 0) {
                  const { text: text2 } = this;
                  const slice = chunk.slice(start, this.prevI);
                  if (text2.length !== 0) {
                    handler(text2 + slice);
                    this.text = "";
                  } else if (slice.length !== 0) {
                    handler(slice);
                  }
                }
                break outRootLoop;
              }
              case AMP:
                this.state = S_ENTITY;
                this.entityReturnState = S_TEXT;
                if (handler !== void 0) {
                  this.text += chunk.slice(start, this.prevI);
                }
                nonSpace = true;
                break outRootLoop;
              case NL_LIKE:
                if (handler !== void 0) {
                  this.text += `${chunk.slice(start, this.prevI)}
`;
                }
                start = this.i;
                break;
              case EOC:
                if (handler !== void 0) {
                  this.text += chunk.slice(start);
                }
                break outRootLoop;
              default:
                if (!isS(code)) {
                  nonSpace = true;
                }
            }
          }
        if (!nonSpace) {
          return;
        }
        if (!this.sawRoot && !this.reportedTextBeforeRoot) {
          this.fail("text data outside of root node.");
          this.reportedTextBeforeRoot = true;
        }
        if (this.closedRoot && !this.reportedTextAfterRoot) {
          this.fail("text data outside of root node.");
          this.reportedTextAfterRoot = true;
        }
      }
      pushAttribNS(name, value) {
        var _a2;
        const { prefix, local } = this.qname(name);
        const attr2 = { name, prefix, local, value };
        this.attribList.push(attr2);
        (_a2 = this.attributeHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this, attr2);
        if (prefix === "xmlns") {
          const trimmed = value.trim();
          if (this.currentXMLVersion === "1.0" && trimmed === "") {
            this.fail("invalid attempt to undefine prefix in XML 1.0");
          }
          this.topNS[local] = trimmed;
          nsPairCheck(this, local, trimmed);
        } else if (name === "xmlns") {
          const trimmed = value.trim();
          this.topNS[""] = trimmed;
          nsPairCheck(this, "", trimmed);
        }
      }
      pushAttribPlain(name, value) {
        var _a2;
        const attr2 = { name, value };
        this.attribList.push(attr2);
        (_a2 = this.attributeHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this, attr2);
      }
      /**
       * End parsing. This performs final well-formedness checks and resets the
       * parser to a clean state.
       *
       * @returns this
       */
      end() {
        var _a2, _b2;
        if (!this.sawRoot) {
          this.fail("document must contain a root element.");
        }
        const { tags } = this;
        while (tags.length > 0) {
          const tag = tags.pop();
          this.fail(`unclosed tag: ${tag.name}`);
        }
        if (this.state !== S_BEGIN && this.state !== S_TEXT) {
          this.fail("unexpected end.");
        }
        const { text: text2 } = this;
        if (text2.length !== 0) {
          (_a2 = this.textHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this, text2);
          this.text = "";
        }
        this._closed = true;
        (_b2 = this.endHandler) === null || _b2 === void 0 ? void 0 : _b2.call(this);
        this._init();
        return this;
      }
      /**
       * Resolve a namespace prefix.
       *
       * @param prefix The prefix to resolve.
       *
       * @returns The namespace URI or ``undefined`` if the prefix is not defined.
       */
      resolve(prefix) {
        var _a2, _b2;
        let uri = this.topNS[prefix];
        if (uri !== void 0) {
          return uri;
        }
        const { tags } = this;
        for (let index = tags.length - 1; index >= 0; index--) {
          uri = tags[index].ns[prefix];
          if (uri !== void 0) {
            return uri;
          }
        }
        uri = this.ns[prefix];
        if (uri !== void 0) {
          return uri;
        }
        return (_b2 = (_a2 = this.opt).resolvePrefix) === null || _b2 === void 0 ? void 0 : _b2.call(_a2, prefix);
      }
      /**
       * Parse a qname into its prefix and local name parts.
       *
       * @param name The name to parse
       *
       * @returns
       */
      qname(name) {
        const colon = name.indexOf(":");
        if (colon === -1) {
          return { prefix: "", local: name };
        }
        const local = name.slice(colon + 1);
        const prefix = name.slice(0, colon);
        if (prefix === "" || local === "" || local.includes(":")) {
          this.fail(`malformed name: ${name}.`);
        }
        return { prefix, local };
      }
      processAttribsNS() {
        var _a2;
        const { attribList } = this;
        const tag = this.tag;
        {
          const { prefix, local } = this.qname(tag.name);
          tag.prefix = prefix;
          tag.local = local;
          const uri = tag.uri = (_a2 = this.resolve(prefix)) !== null && _a2 !== void 0 ? _a2 : "";
          if (prefix !== "") {
            if (prefix === "xmlns") {
              this.fail('tags may not have "xmlns" as prefix.');
            }
            if (uri === "") {
              this.fail(`unbound namespace prefix: ${JSON.stringify(prefix)}.`);
              tag.uri = prefix;
            }
          }
        }
        if (attribList.length === 0) {
          return;
        }
        const { attributes } = tag;
        const seen = /* @__PURE__ */ new Set();
        for (const attr2 of attribList) {
          const { name, prefix, local } = attr2;
          let uri;
          let eqname;
          if (prefix === "") {
            uri = name === "xmlns" ? XMLNS_NAMESPACE : "";
            eqname = name;
          } else {
            uri = this.resolve(prefix);
            if (uri === void 0) {
              this.fail(`unbound namespace prefix: ${JSON.stringify(prefix)}.`);
              uri = prefix;
            }
            eqname = `{${uri}}${local}`;
          }
          if (seen.has(eqname)) {
            this.fail(`duplicate attribute: ${eqname}.`);
          }
          seen.add(eqname);
          attr2.uri = uri;
          attributes[name] = attr2;
        }
        this.attribList = [];
      }
      processAttribsPlain() {
        const { attribList } = this;
        const attributes = this.tag.attributes;
        for (const { name, value } of attribList) {
          if (attributes[name] !== void 0) {
            this.fail(`duplicate attribute: ${name}.`);
          }
          attributes[name] = value;
        }
        this.attribList = [];
      }
      /**
       * Handle a complete open tag. This parser code calls this once it has seen
       * the whole tag. This method checks for well-formeness and then emits
       * ``onopentag``.
       */
      openTag() {
        var _a2;
        this.processAttribs();
        const { tags } = this;
        const tag = this.tag;
        tag.isSelfClosing = false;
        (_a2 = this.openTagHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this, tag);
        tags.push(tag);
        this.state = S_TEXT;
        this.name = "";
      }
      /**
       * Handle a complete self-closing tag. This parser code calls this once it has
       * seen the whole tag. This method checks for well-formeness and then emits
       * ``onopentag`` and ``onclosetag``.
       */
      openSelfClosingTag() {
        var _a2, _b2, _c;
        this.processAttribs();
        const { tags } = this;
        const tag = this.tag;
        tag.isSelfClosing = true;
        (_a2 = this.openTagHandler) === null || _a2 === void 0 ? void 0 : _a2.call(this, tag);
        (_b2 = this.closeTagHandler) === null || _b2 === void 0 ? void 0 : _b2.call(this, tag);
        const top = this.tag = (_c = tags[tags.length - 1]) !== null && _c !== void 0 ? _c : null;
        if (top === null) {
          this.closedRoot = true;
        }
        this.state = S_TEXT;
        this.name = "";
      }
      /**
       * Handle a complete close tag. This parser code calls this once it has seen
       * the whole tag. This method checks for well-formeness and then emits
       * ``onclosetag``.
       */
      closeTag() {
        const { tags, name } = this;
        this.state = S_TEXT;
        this.name = "";
        if (name === "") {
          this.fail("weird empty close tag.");
          this.text += "</>";
          return;
        }
        const handler = this.closeTagHandler;
        let l = tags.length;
        while (l-- > 0) {
          const tag = this.tag = tags.pop();
          this.topNS = tag.ns;
          handler === null || handler === void 0 ? void 0 : handler(tag);
          if (tag.name === name) {
            break;
          }
          this.fail("unexpected close tag.");
        }
        if (l === 0) {
          this.closedRoot = true;
        } else if (l < 0) {
          this.fail(`unmatched closing tag: ${name}.`);
          this.text += `</${name}>`;
        }
      }
      /**
       * Resolves an entity. Makes any necessary well-formedness checks.
       *
       * @param entity The entity to resolve.
       *
       * @returns The parsed entity.
       */
      parseEntity(entity) {
        if (entity[0] !== "#") {
          const defined = this.ENTITIES[entity];
          if (defined !== void 0) {
            return defined;
          }
          this.fail(this.isName(entity) ? "undefined entity." : "disallowed character in entity name.");
          return `&${entity};`;
        }
        let num = NaN;
        if (entity[1] === "x" && /^#x[0-9a-f]+$/i.test(entity)) {
          num = parseInt(entity.slice(2), 16);
        } else if (/^#[0-9]+$/.test(entity)) {
          num = parseInt(entity.slice(1), 10);
        }
        if (!this.isChar(num)) {
          this.fail("malformed character entity.");
          return `&${entity};`;
        }
        return String.fromCodePoint(num);
      }
    };
    exports.SaxesParser = SaxesParser2;
  }
});

// src/core/engine.ts
import { constants } from "node:fs";
import { copyFile, link, mkdtemp as mkdtemp2, rm as rm2, unlink, writeFile as writeFile2 } from "node:fs/promises";
import { basename, extname as extname3, join as join5 } from "node:path";

// src/documents/documents.ts
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// src/documents/xml.ts
var import_saxes = __toESM(require_saxes(), 1);

// node_modules/fflate/esm/index.mjs
import { createRequire } from "module";
var require2 = createRequire("/");
var _a;
var Worker;
var isMarkedAsUntransferable;
try {
  _a = require2("worker_threads"), Worker = _a.Worker, isMarkedAsUntransferable = _a.isMarkedAsUntransferable;
} catch (e) {
}
var u8 = Uint8Array;
var u16 = Uint16Array;
var i32 = Int32Array;
var fleb = new u8([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  /* unused */
  0,
  0,
  /* impossible */
  0
]);
var fdeb = new u8([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  /* unused */
  0,
  0
]);
var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var freb = function(eb, start) {
  var b = new u16(31);
  for (var i2 = 0; i2 < 31; ++i2) {
    b[i2] = start += 1 << eb[i2 - 1];
  }
  var r = new i32(b[30]);
  for (var i2 = 1; i2 < 30; ++i2) {
    for (var j = b[i2]; j < b[i2 + 1]; ++j) {
      r[j] = j - b[i2] << 5 | i2;
    }
  }
  return { b, r };
};
var _a = freb(fleb, 2);
var fl = _a.b;
var revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0);
var fd = _b.b;
var revfd = _b.r;
var rev = new u16(32768);
for (i = 0; i < 32768; ++i) {
  x = (i & 43690) >> 1 | (i & 21845) << 1;
  x = (x & 52428) >> 2 | (x & 13107) << 2;
  x = (x & 61680) >> 4 | (x & 3855) << 4;
  rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
}
var x;
var i;
var hMap = (function(cd, mb, r) {
  var s = cd.length;
  var i2 = 0;
  var l = new u16(mb);
  for (; i2 < s; ++i2) {
    if (cd[i2])
      ++l[cd[i2] - 1];
  }
  var le = new u16(mb);
  for (i2 = 1; i2 < mb; ++i2) {
    le[i2] = le[i2 - 1] + l[i2 - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        var sv = i2 << 4 | cd[i2];
        var r_1 = mb - cd[i2];
        var v = le[cd[i2] - 1]++ << r_1;
        for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
          co[rev[v] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        co[i2] = rev[le[cd[i2] - 1]++] >> 15 - cd[i2];
      }
    }
  }
  return co;
});
var flt = new u8(288);
for (i = 0; i < 144; ++i)
  flt[i] = 8;
var i;
for (i = 144; i < 256; ++i)
  flt[i] = 9;
var i;
for (i = 256; i < 280; ++i)
  flt[i] = 7;
var i;
for (i = 280; i < 288; ++i)
  flt[i] = 8;
var i;
var fdt = new u8(32);
for (i = 0; i < 32; ++i)
  fdt[i] = 5;
var i;
var flm = /* @__PURE__ */ hMap(flt, 9, 0);
var flrm = /* @__PURE__ */ hMap(flt, 9, 1);
var fdm = /* @__PURE__ */ hMap(fdt, 5, 0);
var fdrm = /* @__PURE__ */ hMap(fdt, 5, 1);
var max = function(a) {
  var m = a[0];
  for (var i2 = 1; i2 < a.length; ++i2) {
    if (a[i2] > m)
      m = a[i2];
  }
  return m;
};
var bits = function(d, p, m) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
};
var bits16 = function(d, p) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
};
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v, s, e) {
  if (s == null || s < 0)
    s = 0;
  if (e == null || e > v.length)
    e = v.length;
  return new u8(v.subarray(s, e));
};
var ec = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  // determined by compression function
  "no callback",
  "invalid UTF-8 data",
  "extra field too long",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data"
  // determined by unknown compression method
];
var err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
};
var inflt = function(dat, st, buf, dict) {
  var sl = dat.length, dl = dict ? dict.length : 0;
  if (!sl || st.f && !st.l)
    return buf || new u8(0);
  var noBuf = !buf;
  var resize = noBuf || st.i != 2;
  var noSt = st.i;
  if (noBuf)
    buf = new u8(sl * 3);
  var cbuf = function(l2) {
    var bl = buf.length;
    if (l2 > bl) {
      var nbuf = new u8(Math.max(bl * 2, l2));
      nbuf.set(buf);
      buf = nbuf;
    }
  };
  var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
  var tbts = sl * 8;
  do {
    if (!lm) {
      final = bits(dat, pos, 1);
      var type = bits(dat, pos + 1, 3);
      pos += 3;
      if (!type) {
        var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
        if (t > sl) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + l);
        buf.set(dat.subarray(s, t), bt);
        st.b = bt += l, st.p = pos = t * 8, st.f = final;
        continue;
      } else if (type == 1)
        lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
      else if (type == 2) {
        var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
        var tl = hLit + bits(dat, pos + 5, 31) + 1;
        pos += 14;
        var ldt = new u8(tl);
        var clt = new u8(19);
        for (var i2 = 0; i2 < hcLen; ++i2) {
          clt[clim[i2]] = bits(dat, pos + i2 * 3, 7);
        }
        pos += hcLen * 3;
        var clb = max(clt), clbmsk = (1 << clb) - 1;
        var clm = hMap(clt, clb, 1);
        for (var i2 = 0; i2 < tl; ) {
          var r = clm[bits(dat, pos, clbmsk)];
          pos += r & 15;
          var s = r >> 4;
          if (s < 16) {
            ldt[i2++] = s;
          } else {
            var c = 0, n = 0;
            if (s == 16)
              n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i2 - 1];
            else if (s == 17)
              n = 3 + bits(dat, pos, 7), pos += 3;
            else if (s == 18)
              n = 11 + bits(dat, pos, 127), pos += 7;
            while (n--)
              ldt[i2++] = c;
          }
        }
        var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
        lbt = max(lt);
        dbt = max(dt);
        lm = hMap(lt, lbt, 1);
        dm = hMap(dt, dbt, 1);
      } else
        err(1);
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
    }
    if (resize)
      cbuf(bt + 131072);
    var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
    var lpos = pos;
    for (; ; lpos = pos) {
      var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
      pos += c & 15;
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
      if (!c)
        err(2);
      if (sym < 256)
        buf[bt++] = sym;
      else if (sym == 256) {
        lpos = pos, lm = null;
        break;
      } else {
        var add = sym - 254;
        if (sym > 264) {
          var i2 = sym - 257, b = fleb[i2];
          add = bits(dat, pos, (1 << b) - 1) + fl[i2];
          pos += b;
        }
        var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
        if (!d)
          err(3);
        pos += d & 15;
        var dt = fd[dsym];
        if (dsym > 3) {
          var b = fdeb[dsym];
          dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
        }
        if (pos > tbts) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + 131072);
        var end = bt + add;
        if (bt < dt) {
          var shift = dl - dt, dend = Math.min(dt, end);
          if (shift + bt < 0)
            err(3);
          for (; bt < dend; ++bt)
            buf[bt] = dict[shift + bt];
        }
        for (; bt < end; ++bt)
          buf[bt] = buf[bt - dt];
      }
    }
    st.l = lm, st.p = lpos, st.b = bt, st.f = final;
    if (lm)
      final = 1, st.m = lbt, st.d = dm, st.n = dbt;
  } while (!final);
  return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
};
var wbits = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
};
var wbits16 = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
  d[o + 2] |= v >> 16;
};
var hTree = function(d, mb) {
  var t = [];
  for (var i2 = 0; i2 < d.length; ++i2) {
    if (d[i2])
      t.push({ s: i2, f: d[i2] });
  }
  var s = t.length;
  var t2 = t.slice();
  if (!s)
    return { t: et, l: 0 };
  if (s == 1) {
    var v = new u8(t[0].s + 1);
    v[t[0].s] = 1;
    return { t: v, l: 1 };
  }
  t.sort(function(a, b) {
    return a.f - b.f;
  });
  t.push({ s: -1, f: 25001 });
  var l = t[0], r = t[1], i0 = 0, i1 = 1, i22 = 2;
  t[0] = { s: -1, f: l.f + r.f, l, r };
  while (i1 != s - 1) {
    l = t[t[i0].f < t[i22].f ? i0++ : i22++];
    r = t[i0 != i1 && t[i0].f < t[i22].f ? i0++ : i22++];
    t[i1++] = { s: -1, f: l.f + r.f, l, r };
  }
  var maxSym = t2[0].s;
  for (var i2 = 1; i2 < s; ++i2) {
    if (t2[i2].s > maxSym)
      maxSym = t2[i2].s;
  }
  var tr = new u16(maxSym + 1);
  var mbt = ln(t[i1 - 1], tr, 0);
  if (mbt > mb) {
    var i2 = 0, dt = 0;
    var lft = mbt - mb, cst = 1 << lft;
    t2.sort(function(a, b) {
      return tr[b.s] - tr[a.s] || a.f - b.f;
    });
    for (; i2 < s; ++i2) {
      var i2_1 = t2[i2].s;
      if (tr[i2_1] > mb) {
        dt += cst - (1 << mbt - tr[i2_1]);
        tr[i2_1] = mb;
      } else
        break;
    }
    dt >>= lft;
    while (dt > 0) {
      var i2_2 = t2[i2].s;
      if (tr[i2_2] < mb)
        dt -= 1 << mb - tr[i2_2]++ - 1;
      else
        ++i2;
    }
    for (; i2 >= 0 && dt; --i2) {
      var i2_3 = t2[i2].s;
      if (tr[i2_3] == mb) {
        --tr[i2_3];
        ++dt;
      }
    }
    mbt = mb;
  }
  return { t: new u8(tr), l: mbt };
};
var ln = function(n, l, d) {
  return n.s == -1 ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1)) : l[n.s] = d;
};
var lc = function(c) {
  var s = c.length;
  while (s && !c[--s])
    ;
  var cl = new u16(++s);
  var cli = 0, cln = c[0], cls = 1;
  var w = function(v) {
    cl[cli++] = v;
  };
  for (var i2 = 1; i2 <= s; ++i2) {
    if (c[i2] == cln && i2 != s)
      ++cls;
    else {
      if (!cln && cls > 2) {
        for (; cls > 138; cls -= 138)
          w(32754);
        if (cls > 2) {
          w(cls > 10 ? cls - 11 << 5 | 28690 : cls - 3 << 5 | 12305);
          cls = 0;
        }
      } else if (cls > 3) {
        w(cln), --cls;
        for (; cls > 6; cls -= 6)
          w(8304);
        if (cls > 2)
          w(cls - 3 << 5 | 8208), cls = 0;
      }
      while (cls--)
        w(cln);
      cls = 1;
      cln = c[i2];
    }
  }
  return { c: cl.subarray(0, cli), n: s };
};
var clen = function(cf, cl) {
  var l = 0;
  for (var i2 = 0; i2 < cl.length; ++i2)
    l += cf[i2] * cl[i2];
  return l;
};
var wfblk = function(out, pos, dat) {
  var s = dat.length;
  var o = shft(pos + 2);
  out[o] = s & 255;
  out[o + 1] = s >> 8;
  out[o + 2] = out[o] ^ 255;
  out[o + 3] = out[o + 1] ^ 255;
  for (var i2 = 0; i2 < s; ++i2)
    out[o + i2 + 4] = dat[i2];
  return (o + 4 + s) * 8;
};
var wblk = function(dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
  wbits(out, p++, final);
  ++lf[256];
  var _a2 = hTree(lf, 15), dlt = _a2.t, mlb = _a2.l;
  var _b2 = hTree(df, 15), ddt = _b2.t, mdb = _b2.l;
  var _c = lc(dlt), lclt = _c.c, nlc = _c.n;
  var _d = lc(ddt), lcdt = _d.c, ndc = _d.n;
  var lcfreq = new u16(19);
  for (var i2 = 0; i2 < lclt.length; ++i2)
    ++lcfreq[lclt[i2] & 31];
  for (var i2 = 0; i2 < lcdt.length; ++i2)
    ++lcfreq[lcdt[i2] & 31];
  var _e = hTree(lcfreq, 7), lct = _e.t, mlcb = _e.l;
  var nlcc = 19;
  for (; nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc)
    ;
  var flen = bl + 5 << 3;
  var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
  var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
  if (bs >= 0 && flen <= ftlen && flen <= dtlen)
    return wfblk(out, p, dat.subarray(bs, bs + bl));
  var lm, ll, dm, dl;
  wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
  if (dtlen < ftlen) {
    lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
    var llm = hMap(lct, mlcb, 0);
    wbits(out, p, nlc - 257);
    wbits(out, p + 5, ndc - 1);
    wbits(out, p + 10, nlcc - 4);
    p += 14;
    for (var i2 = 0; i2 < nlcc; ++i2)
      wbits(out, p + 3 * i2, lct[clim[i2]]);
    p += 3 * nlcc;
    var lcts = [lclt, lcdt];
    for (var it = 0; it < 2; ++it) {
      var clct = lcts[it];
      for (var i2 = 0; i2 < clct.length; ++i2) {
        var len = clct[i2] & 31;
        wbits(out, p, llm[len]), p += lct[len];
        if (len > 15)
          wbits(out, p, clct[i2] >> 5 & 127), p += clct[i2] >> 12;
      }
    }
  } else {
    lm = flm, ll = flt, dm = fdm, dl = fdt;
  }
  for (var i2 = 0; i2 < li; ++i2) {
    var sym = syms[i2];
    if (sym > 255) {
      var len = sym >> 18 & 31;
      wbits16(out, p, lm[len + 257]), p += ll[len + 257];
      if (len > 7)
        wbits(out, p, sym >> 23 & 31), p += fleb[len];
      var dst = sym & 31;
      wbits16(out, p, dm[dst]), p += dl[dst];
      if (dst > 3)
        wbits16(out, p, sym >> 5 & 8191), p += fdeb[dst];
    } else {
      wbits16(out, p, lm[sym]), p += ll[sym];
    }
  }
  wbits16(out, p, lm[256]);
  return p + ll[256];
};
var deo = /* @__PURE__ */ new i32([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]);
var et = /* @__PURE__ */ new u8(0);
var dflt = function(dat, lvl, plvl, pre, post, st) {
  var s = st.z || dat.length;
  var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7e3)) + post);
  var w = o.subarray(pre, o.length - post);
  var lst = st.l;
  var pos = (st.r || 0) & 7;
  if (lvl) {
    if (pos)
      w[0] = st.r >> 3;
    var opt = deo[lvl - 1];
    var n = opt >> 13, c = opt & 8191;
    var msk_1 = (1 << plvl) - 1;
    var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
    var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
    var hsh = function(i3) {
      return (dat[i3] ^ dat[i3 + 1] << bs1_1 ^ dat[i3 + 2] << bs2_1) & msk_1;
    };
    var syms = new i32(25e3);
    var lf = new u16(288), df = new u16(32);
    var lc_1 = 0, eb = 0, i2 = st.i || 0, li = 0, wi = st.w || 0, bs = 0;
    for (; i2 + 2 < s; ++i2) {
      var hv = hsh(i2);
      var imod = i2 & 32767, pimod = head[hv];
      prev[imod] = pimod;
      head[hv] = imod;
      if (wi <= i2) {
        var rem = s - i2;
        if ((lc_1 > 7e3 || li > 24576) && (rem > 423 || !lst)) {
          pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i2 - bs, pos);
          li = lc_1 = eb = 0, bs = i2;
          for (var j = 0; j < 286; ++j)
            lf[j] = 0;
          for (var j = 0; j < 30; ++j)
            df[j] = 0;
        }
        var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
        if (rem > 2 && hv == hsh(i2 - dif)) {
          var maxn = Math.min(n, rem) - 1;
          var maxd = Math.min(32767, i2);
          var ml = Math.min(258, rem);
          while (dif <= maxd && --ch_1 && imod != pimod) {
            if (dat[i2 + l] == dat[i2 + l - dif]) {
              var nl = 0;
              for (; nl < ml && dat[i2 + nl] == dat[i2 + nl - dif]; ++nl)
                ;
              if (nl > l) {
                l = nl, d = dif;
                if (nl > maxn)
                  break;
                var mmd = Math.min(dif, nl - 2);
                var md = 0;
                for (var j = 0; j < mmd; ++j) {
                  var ti = i2 - dif + j & 32767;
                  var pti = prev[ti];
                  var cd = ti - pti & 32767;
                  if (cd > md)
                    md = cd, pimod = ti;
                }
              }
            }
            imod = pimod, pimod = prev[imod];
            dif += imod - pimod & 32767;
          }
        }
        if (d) {
          syms[li++] = 268435456 | revfl[l] << 18 | revfd[d];
          var lin = revfl[l] & 31, din = revfd[d] & 31;
          eb += fleb[lin] + fdeb[din];
          ++lf[257 + lin];
          ++df[din];
          wi = i2 + l;
          ++lc_1;
        } else {
          syms[li++] = dat[i2];
          ++lf[dat[i2]];
        }
      }
    }
    for (i2 = Math.max(i2, wi); i2 < s; ++i2) {
      syms[li++] = dat[i2];
      ++lf[dat[i2]];
    }
    pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i2 - bs, pos);
    if (!lst) {
      st.r = pos & 7 | w[pos / 8 | 0] << 3;
      pos -= 7;
      st.h = head, st.p = prev, st.i = i2, st.w = wi;
    }
  } else {
    for (var i2 = st.w || 0; i2 < s + lst; i2 += 65535) {
      var e = i2 + 65535;
      if (e >= s) {
        w[pos / 8 | 0] = lst;
        e = s;
      }
      pos = wfblk(w, pos + 1, dat.subarray(i2, e));
    }
    st.i = s;
  }
  return slc(o, 0, pre + shft(pos) + post);
};
var crct = /* @__PURE__ */ (function() {
  var t = new Int32Array(256);
  for (var i2 = 0; i2 < 256; ++i2) {
    var c = i2, k = 9;
    while (--k)
      c = (c & 1 && -306674912) ^ c >>> 1;
    t[i2] = c;
  }
  return t;
})();
var crc = function() {
  var c = -1;
  return {
    p: function(d) {
      var cr = c;
      for (var i2 = 0; i2 < d.length; ++i2)
        cr = crct[cr & 255 ^ d[i2]] ^ cr >>> 8;
      c = cr;
    },
    d: function() {
      return ~c;
    }
  };
};
var dopt = function(dat, opt, pre, post, st) {
  if (!st) {
    st = { l: 1 };
    if (opt.dictionary) {
      var dict = opt.dictionary.subarray(-32768);
      var newDat = new u8(dict.length + dat.length);
      newDat.set(dict);
      newDat.set(dat, dict.length);
      dat = newDat;
      st.w = dict.length;
    }
  }
  return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20 : 12 + opt.mem, pre, post, st);
};
var mrg = function(a, b) {
  var o = {};
  for (var k in a)
    o[k] = a[k];
  for (var k in b)
    o[k] = b[k];
  return o;
};
var b2 = function(d, b) {
  return d[b] | d[b + 1] << 8;
};
var b4 = function(d, b) {
  return (d[b] | d[b + 1] << 8 | d[b + 2] << 16 | d[b + 3] << 24) >>> 0;
};
var b8 = function(d, b) {
  return b4(d, b) + b4(d, b + 4) * 4294967296;
};
var wbytes = function(d, b, v) {
  for (; v; ++b)
    d[b] = v, v >>>= 8;
};
function deflateSync(data, opts) {
  return dopt(data, opts || {}, 0, 0);
}
function inflateSync(data, opts) {
  return inflt(data, { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
var fltn = function(d, p, t, o) {
  for (var k in d) {
    var val = d[k], n = p + k, op = o;
    if (Array.isArray(val))
      op = mrg(o, val[1]), val = val[0];
    if (ArrayBuffer.isView(val))
      t[n] = [val, op];
    else {
      t[n += "/"] = [new u8(0), op];
      fltn(val, n, t, o);
    }
  }
};
var te = typeof TextEncoder != "undefined" && /* @__PURE__ */ new TextEncoder();
var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
var tds = 0;
try {
  td.decode(et, { stream: true });
  tds = 1;
} catch (e) {
}
var dutf8 = function(d) {
  for (var r = "", i2 = 0; ; ) {
    var c = d[i2++];
    var eb = (c > 127) + (c > 223) + (c > 239);
    if (i2 + eb > d.length)
      return { s: r, r: slc(d, i2 - 1) };
    if (!eb)
      r += String.fromCharCode(c);
    else if (eb == 3) {
      c = ((c & 15) << 18 | (d[i2++] & 63) << 12 | (d[i2++] & 63) << 6 | d[i2++] & 63) - 65536, r += String.fromCharCode(55296 | c >> 10, 56320 | c & 1023);
    } else if (eb & 1)
      r += String.fromCharCode((c & 31) << 6 | d[i2++] & 63);
    else
      r += String.fromCharCode((c & 15) << 12 | (d[i2++] & 63) << 6 | d[i2++] & 63);
  }
};
function strToU8(str2, latin1) {
  if (latin1) {
    var ar_1 = new u8(str2.length);
    for (var i2 = 0; i2 < str2.length; ++i2)
      ar_1[i2] = str2.charCodeAt(i2);
    return ar_1;
  }
  if (te)
    return te.encode(str2);
  var l = str2.length;
  var ar = new u8(str2.length + (str2.length >> 1));
  var ai = 0;
  var w = function(v) {
    ar[ai++] = v;
  };
  for (var i2 = 0; i2 < l; ++i2) {
    if (ai + 5 > ar.length) {
      var n = new u8(ai + 8 + (l - i2 << 1));
      n.set(ar);
      ar = n;
    }
    var c = str2.charCodeAt(i2);
    if (c < 128 || latin1)
      w(c);
    else if (c < 2048)
      w(192 | c >> 6), w(128 | c & 63);
    else if (c > 55295 && c < 57344)
      c = 65536 + (c & 1023 << 10) | str2.charCodeAt(++i2) & 1023, w(240 | c >> 18), w(128 | c >> 12 & 63), w(128 | c >> 6 & 63), w(128 | c & 63);
    else
      w(224 | c >> 12), w(128 | c >> 6 & 63), w(128 | c & 63);
  }
  return slc(ar, 0, ai);
}
function strFromU8(dat, latin1) {
  if (latin1) {
    var r = "";
    for (var i2 = 0; i2 < dat.length; i2 += 16384)
      r += String.fromCharCode.apply(null, dat.subarray(i2, i2 + 16384));
    return r;
  } else if (td) {
    return td.decode(dat);
  } else {
    var _a2 = dutf8(dat), s = _a2.s, r = _a2.r;
    if (r.length)
      err(8);
    return s;
  }
}
var slzh = function(d, b) {
  return b + 30 + b2(d, b + 26) + b2(d, b + 28);
};
var zh = function(d, b, z) {
  var fnl = b2(d, b + 28), efl = b2(d, b + 30), fn = strFromU8(d.subarray(b + 46, b + 46 + fnl), !(b2(d, b + 8) & 2048)), es = b + 46 + fnl;
  var _a2 = z64hs(d, es, efl, z, b4(d, b + 20), b4(d, b + 24), b4(d, b + 42)), sc = _a2[0], su = _a2[1], off = _a2[2];
  return [b2(d, b + 10), sc, su, fn, es + efl + b2(d, b + 32), off];
};
var z64hs = function(d, b, l, z, sc, su, off) {
  var nsc = sc == 4294967295, nsu = su == 4294967295, noff = off == 4294967295, e = b + l;
  var nf = nsc + nsu + noff;
  if (z && nf) {
    for (; b + 4 < e; b += 4 + b2(d, b + 2)) {
      if (b2(d, b) == 1) {
        return [
          nsc ? b8(d, b + 4 + 8 * nsu) : sc,
          nsu ? b8(d, b + 4) : su,
          noff ? b8(d, b + 4 + 8 * (nsu + nsc)) : off,
          1
        ];
      }
    }
    if (z < 2)
      err(13);
  }
  return [sc, su, off, 0];
};
var exfl = function(ex) {
  var le = 0;
  if (ex) {
    for (var k in ex) {
      var l = ex[k].length;
      if (l > 65535)
        err(9);
      le += l + 4;
    }
  }
  return le;
};
var wzh = function(d, b, f, fn, u, c, ce, co) {
  var fl2 = fn.length, ex = f.extra, col = co && co.length;
  var exl = exfl(ex);
  wbytes(d, b, ce != null ? 33639248 : 67324752), b += 4;
  if (ce != null)
    d[b++] = 20, d[b++] = f.os;
  d[b] = 20, b += 2;
  d[b++] = f.flag << 1 | (c < 0 && 8), d[b++] = u && 8;
  d[b++] = f.compression & 255, d[b++] = f.compression >> 8;
  var dt = new Date(f.mtime == null ? Date.now() : f.mtime), y = dt.getFullYear() - 1980;
  if (y < 0 || y > 119)
    err(10);
  wbytes(d, b, y << 25 | dt.getMonth() + 1 << 21 | dt.getDate() << 16 | dt.getHours() << 11 | dt.getMinutes() << 5 | dt.getSeconds() >> 1), b += 4;
  if (c != -1) {
    wbytes(d, b, f.crc);
    wbytes(d, b + 4, c < 0 ? -c - 2 : c);
    wbytes(d, b + 8, f.size);
  }
  wbytes(d, b + 12, fl2);
  wbytes(d, b + 14, exl), b += 16;
  if (ce != null) {
    wbytes(d, b, col);
    wbytes(d, b + 6, f.attrs);
    wbytes(d, b + 10, ce), b += 14;
  }
  d.set(fn, b);
  b += fl2;
  if (exl) {
    for (var k in ex) {
      var exf = ex[k], l = exf.length;
      wbytes(d, b, +k);
      wbytes(d, b + 2, l);
      d.set(exf, b + 4), b += 4 + l;
    }
  }
  if (col)
    d.set(co, b), b += col;
  return b;
};
var wzf = function(o, b, c, d, e) {
  wbytes(o, b, 101010256);
  wbytes(o, b + 8, c);
  wbytes(o, b + 10, c);
  wbytes(o, b + 12, d);
  wbytes(o, b + 16, e);
};
function zipSync(data, opts) {
  if (!opts)
    opts = {};
  var r = {};
  var files = [];
  fltn(data, "", r, opts);
  var o = 0;
  var tot = 0;
  for (var fn in r) {
    var _a2 = r[fn], file = _a2[0], p = _a2[1];
    var compression = p.level == 0 ? 0 : 8;
    var f = strToU8(fn), s = f.length;
    var com = p.comment, m = com && strToU8(com), ms = m && m.length;
    var exl = exfl(p.extra);
    if (s > 65535)
      err(11);
    var d = compression ? deflateSync(file, p) : file, l = d.length;
    var c = crc();
    c.p(file);
    files.push(mrg(p, {
      size: file.length,
      crc: c.d(),
      c: d,
      f,
      m,
      u: s != fn.length || m && com.length != ms,
      o,
      compression
    }));
    o += 30 + s + exl + l;
    tot += 76 + 2 * (s + exl) + (ms || 0) + l;
  }
  var out = new u8(tot + 22), oe = o, cdl = tot - o;
  for (var i2 = 0; i2 < files.length; ++i2) {
    var f = files[i2];
    wzh(out, f.o, f, f.f, f.u, f.c.length);
    var badd = 30 + f.f.length + exfl(f.extra);
    out.set(f.c, f.o + badd);
    wzh(out, o, f, f.f, f.u, f.c.length, f.o, f.m), o += 16 + badd + (f.m ? f.m.length : 0);
  }
  wzf(out, o, files.length, cdl, oe);
  return out;
}
function unzipSync(data, opts) {
  var files = {};
  var e = data.length - 22;
  for (; b4(data, e) != 101010256; --e) {
    if (!e || data.length - e > 65558)
      err(13);
  }
  ;
  var c = b2(data, e + 8);
  if (!c)
    return {};
  var o = b4(data, e + 16);
  var z = b4(data, e - 20) == 117853008;
  if (z) {
    var ze = b4(data, e - 12);
    z = b4(data, ze) == 101075792;
    if (z) {
      c = b4(data, ze + 32);
      o = b4(data, ze + 48);
    }
  }
  var fltr = opts && opts.filter;
  for (var i2 = 0; i2 < c; ++i2) {
    var _a2 = zh(data, o, z), c_2 = _a2[0], sc = _a2[1], su = _a2[2], fn = _a2[3], no = _a2[4], off = _a2[5], b = slzh(data, off);
    o = no;
    if (!fltr || fltr({
      name: fn,
      size: sc,
      originalSize: su,
      compression: c_2
    })) {
      if (!c_2)
        files[fn] = slc(data, b, b + sc);
      else if (c_2 == 8)
        files[fn] = inflateSync(data.subarray(b, b + sc), { out: new u8(su) });
      else
        err(14, "unknown compression type " + c_2);
    }
  }
  return files;
}

// src/documents/xml.ts
var xmlEscape = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
var utf8 = (value) => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(value);
var bytes = (text2) => new TextEncoder().encode(text2);
var attr = (node, local) => Object.entries(node.attrs).find(([name]) => name.split(":").at(-1) === local)?.[1];
var descendants = function* (node) {
  for (const child2 of node.children) {
    yield child2;
    yield* descendants(child2);
  }
};
function xml(source2, allowDoctype = false) {
  const root = {
    name: "",
    local: "",
    uri: "",
    attrs: {},
    children: [],
    text: "",
    start: 0,
    openEnd: 0,
    closeStart: source2.length,
    end: source2.length
  };
  const stack = [root];
  const parser = new import_saxes.SaxesParser({ xmlns: true });
  let openStart = 0;
  parser.on("doctype", () => ensure(allowDoctype, "unsafe_xml", "Use a document with standard package XML."));
  parser.on("opentagstart", (tag) => {
    openStart = source2.lastIndexOf("<", parser.position - tag.name.length);
  });
  parser.on("opentag", (tag) => {
    ensure(stack.length < 256, "xml_too_deep", "Check the structure of the input document.");
    const parent = stack.at(-1);
    const node = {
      name: tag.name,
      local: tag.local,
      uri: tag.uri,
      attrs: Object.fromEntries(Object.values(tag.attributes).map((value) => [value.name, value.value])),
      text: "",
      children: [],
      parent,
      start: openStart,
      openEnd: parser.position,
      closeStart: parser.position,
      end: parser.position
    };
    parent.children.push(node);
    stack.push(node);
  });
  parser.on("text", (value) => {
    stack.at(-1).text += value;
  });
  parser.on("cdata", (value) => {
    stack.at(-1).text += value;
  });
  parser.on("closetag", (tag) => {
    const node = stack.pop();
    node.end = parser.position;
    if (!tag.isSelfClosing) node.closeStart = source2.lastIndexOf("</", node.end - 1);
  });
  try {
    parser.write(source2).close();
  } catch (error) {
    if (error instanceof Fault) throw error;
    throw new Fault("invalid_xml", "Check the input format or save a fresh copy in its editor.");
  }
  return root;
}
function textOf(node, source2) {
  if (!node) return "";
  if (!node.children.length) return node.text;
  let position = node.openEnd;
  let result = "";
  const decode = (value) => value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gu, "$1").replace(/<!--[\s\S]*?-->/gu, "").replace(/&(amp|lt|gt|quot|apos|#x[0-9a-f]+|#[0-9]+);/giu, (_, entity) => {
    if (entity.startsWith("#"))
      return String.fromCodePoint(
        Number(entity.startsWith("#x") ? "0x" + entity.slice(2) : entity.slice(1))
      );
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[entity] ?? "";
  });
  for (const child2 of node.children) {
    result += decode(source2.slice(position, child2.start)) + textOf(child2, source2);
    position = child2.end;
  }
  return result + decode(source2.slice(position, node.closeStart));
}
function archive(data) {
  let total = 0;
  let entries = 0;
  const names = /* @__PURE__ */ new Set();
  try {
    const content = unzipSync(data, {
      filter: ({ name, originalSize }) => {
        total += originalSize;
        entries++;
        ensure(
          entries <= 2e4 && total <= 160 * 1024 * 1024 && originalSize <= 96 * 1024 * 1024,
          "package_size_limit",
          "Use a smaller document package."
        );
        ensure(
          !names.has(name) && !name.includes("\\") && !name.startsWith("/") && !name.split("/").includes(".."),
          "invalid_package",
          "Save a new package from the document editor."
        );
        names.add(name);
        return true;
      }
    });
    ensure(names.size > 0, "invalid_package", "Save a new package from the document editor.");
    return content;
  } catch (error) {
    if (error instanceof Fault) throw error;
    throw new Fault("invalid_package", "Confirm this input is an open and readable document package.");
  }
}
function pack(parts) {
  return zipSync(parts, { level: 6 });
}

// src/documents/types.ts
function editFingerprint(paragraph, start, end) {
  return sha(paragraph.part + "\n" + paragraph.location + "\n" + paragraph.text + "\n" + start + ":" + end);
}
function validatePlan(scan2, plan) {
  ensure(
    scan2.hash === plan.hash,
    "manuscript_changed",
    "Rescan the manuscript and review changes before exporting."
  );
  const edges = /* @__PURE__ */ new Map();
  const ordered = [...plan.edits].sort((a, b) => a.paragraph - b.paragraph || a.start - b.start);
  for (const item of ordered) {
    const paragraph = scan2.paragraphs[item.paragraph];
    ensure(
      paragraph && item.start >= (edges.get(item.paragraph) ?? 0) && item.end > item.start && item.end <= paragraph.text.length && item.original === paragraph.text.slice(item.start, item.end) && item.fingerprint === editFingerprint(paragraph, item.start, item.end),
      "invalid_edit_plan",
      "Rebuild the citation plan from the current manuscript."
    );
    ensure(
      !paragraph.protected.some((range) => intersects(range, item)),
      "protected_document_range",
      "Edit the protected location in the source editor and rescan."
    );
    edges.set(item.paragraph, item.end);
  }
  return ordered.reverse();
}
function intersects(left, right) {
  return left.start === left.end ? right.start < left.start && left.end < right.end : right.start < left.end && left.start < right.end;
}
function expectedParagraph(paragraph, edits) {
  let value = paragraph.text;
  for (const edit of edits) value = value.slice(0, edit.start) + edit.text + value.slice(edit.end);
  return value;
}

// src/documents/docx.ts
var WORD = /* @__PURE__ */ new Set([
  "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  "http://purl.oclc.org/ooxml/wordprocessingml/main"
]);
var isWord = (node, name) => WORD.has(node.uri) && (name === void 0 || node.local === name);
var protectedContainers = /* @__PURE__ */ new Set([
  "ins",
  "del",
  "moveFrom",
  "moveTo",
  "fldSimple",
  "sdt",
  "hyperlink",
  "smartTag"
]);
var protectedAnchors = /* @__PURE__ */ new Set([
  "drawing",
  "pict",
  "object",
  "bookmarkStart",
  "bookmarkEnd",
  "commentRangeStart",
  "commentRangeEnd",
  "commentReference",
  "footnoteReference",
  "endnoteReference",
  "br",
  "tab",
  "sym",
  "instrText",
  "delText",
  "separator",
  "continuationSeparator"
]);
function protection(node) {
  for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
    if (isWord(ancestor) && protectedContainers.has(ancestor.local)) return "word_" + ancestor.local;
  }
  return void 0;
}
function inspect(data) {
  const parts = archive(data);
  ensure(
    parts["[Content_Types].xml"] && parts["word/document.xml"],
    "invalid_docx",
    "Save a Word DOCX copy and select it."
  );
  ensure(
    !Object.keys(parts).some((name) => /^_xmlsignatures\//iu.test(name) || /vbaProject\.bin$/iu.test(name)),
    "protected_docx_package",
    "Use an unsigned DOCX copy without a macro project."
  );
  if (parts["word/settings.xml"]) {
    const settings = xml(utf8(parts["word/settings.xml"]));
    ensure(
      ![...descendants(settings)].some(
        (node) => isWord(node, "documentProtection") && /^(?:on|true|1)$/iu.test(attr(node, "enforcement") ?? "")
      ),
      "protected_docx_package",
      "Save an editable DOCX copy in Word."
    );
  }
  const included = /* @__PURE__ */ new Set(["word/document.xml", "word/footnotes.xml", "word/endnotes.xml"]);
  const relevant = Object.keys(parts).filter((name) => included.has(name)).sort((a, b) => [...included].indexOf(a) - [...included].indexOf(b));
  const parsed = /* @__PURE__ */ new Map();
  const paragraphs = [];
  let fields = 0;
  for (const part of relevant) {
    const source2 = utf8(parts[part]);
    const root = xml(source2);
    parsed.set(part, { source: source2, root });
    let position = 0;
    let depth = 0;
    const nodes = [...descendants(root)].filter((node) => isWord(node, "p"));
    for (const node of nodes) {
      let visit2 = function(item) {
        if (isWord(item, "p")) return;
        const offset = paragraph.text.length;
        if (isWord(item, "fldChar")) {
          const type = attr(item, "fldCharType");
          if (type === "begin") {
            depth++;
            fields++;
          } else if (type === "end") depth = Math.max(0, depth - 1);
          paragraph.protected.push({ start: offset, end: offset, reason: "word_field" });
        } else if (isWord(item, "t")) {
          paragraph.text += item.text;
          const end = paragraph.text.length;
          const blocked = depth ? "word_field" : protection(item);
          if (blocked) paragraph.protected.push({ start: offset, end, reason: blocked });
          if (end > offset) paragraph.pieces.push({ node: item, start: offset, end });
        } else if (isWord(item) && protectedAnchors.has(item.local)) {
          paragraph.protected.push({ start: offset, end: offset, reason: "word_" + item.local });
          if (item.local === "tab" || item.local === "br") {
            paragraph.text += item.local === "tab" ? "	" : "\n";
            paragraph.protected.push({ start: offset, end: offset + 1, reason: "word_control" });
          }
          return;
        }
        for (const child2 of item.children) visit2(child2);
      };
      var visit = visit2;
      const ancestorNames = /* @__PURE__ */ new Set();
      for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
        if (isWord(ancestor)) ancestorNames.add(ancestor.local);
      }
      const caption = node.children.find((child2) => isWord(child2, "pPr"))?.children.some((child2) => isWord(child2, "pStyle") && /caption/iu.test(attr(child2, "val") ?? ""));
      const paragraph = {
        part,
        node,
        location: String(position++),
        kind: part.includes("footnotes") ? "footnote" : part.includes("endnotes") ? "endnote" : ancestorNames.has("tc") ? "table" : caption ? "caption" : "body",
        text: "",
        protected: [],
        pieces: []
      };
      for (const child2 of node.children) visit2(child2);
      paragraphs.push(paragraph);
    }
    if (depth) {
      for (const paragraph of paragraphs.filter((item) => item.part === part)) {
        paragraph.protected.push({ start: 0, end: paragraph.text.length, reason: "unbalanced_word_field" });
      }
    }
  }
  const counts = {
    tables: [...parsed.values()].flatMap((part) => [...descendants(part.root)]).filter((node) => isWord(node, "tbl")).length,
    footnotes: [...parsed.values()].flatMap((part) => [...descendants(part.root)]).filter((node) => isWord(node, "footnote")).length,
    endnotes: [...parsed.values()].flatMap((part) => [...descendants(part.root)]).filter((node) => isWord(node, "endnote")).length,
    fields
  };
  return { parts, parsed, paragraphs, counts };
}
function scanDocx(data) {
  return inspect(data).paragraphs.map(({ pieces, node, ...paragraph }) => paragraph);
}
function applyDocx(data, plan, edits) {
  const base = inspect(data);
  const patches = /* @__PURE__ */ new Map();
  const nodeValues = /* @__PURE__ */ new Map();
  const getPatches = (part) => {
    if (!patches.has(part)) patches.set(part, []);
    return patches.get(part);
  };
  const patchText = (paragraph, start, end, text2) => {
    const selected = paragraph.pieces.filter((piece) => piece.start < end && start < piece.end);
    ensure(
      selected.length && selected[0].start <= start && selected.at(-1).end >= end,
      "protected_document_range",
      "Replace this citation in Word and rescan the document."
    );
    for (const [i2, piece] of selected.entries()) {
      const value = nodeValues.get(piece.node)?.text ?? piece.node.text;
      const portionStart = Math.max(0, start - piece.start);
      const portionEnd = Math.min(piece.end, end) - piece.start;
      nodeValues.set(piece.node, {
        part: paragraph.part,
        text: value.slice(0, portionStart) + (i2 === 0 ? text2 : "") + value.slice(portionEnd)
      });
    }
  };
  for (const item of edits) patchText(base.paragraphs[item.paragraph], item.start, item.end, item.text);
  const main2 = base.parsed.get("word/document.xml");
  const body2 = [...descendants(main2.root)].find((node) => isWord(node, "body"));
  ensure(body2, "invalid_docx", "Save a fresh DOCX copy with a main document body.");
  const referenceSet = new Set(plan.bibliographyParagraphs);
  const existing = plan.bibliographyParagraphs.map((index) => base.paragraphs[index]);
  const heading = existing[0];
  for (const [index, paragraph] of existing.slice(1).entries()) {
    ensure(
      paragraph.kind === "body" && paragraph.node.parent === body2 && paragraph.protected.length === 0,
      "protected_bibliography",
      "Select a plain bibliography in the main Word document."
    );
    const content = plan.bibliography[index] ?? "";
    if (paragraph.text.length) patchText(paragraph, 0, paragraph.text.length, content);
    else
      ensure(
        !content,
        "protected_bibliography",
        "Use plain nonempty paragraphs for the existing bibliography."
      );
  }
  const additional = plan.bibliography.slice(Math.max(0, existing.length - 1));
  let inserted = 0;
  let insertionIndex = base.paragraphs.filter((paragraph) => paragraph.part === "word/document.xml").length;
  if (additional.length) {
    const after = existing.at(-1);
    ensure(
      !after || after.node.parent === body2,
      "protected_bibliography",
      "Move the bibliography to the document body."
    );
    const sect = body2.children.find((node) => isWord(node, "sectPr"));
    const offset = after ? after.node.end : sect?.start ?? body2.closeStart;
    if (after) insertionIndex = base.paragraphs.indexOf(after) + 1;
    const prefix = body2.name.includes(":") ? body2.name.split(":")[0] + ":" : "";
    const paragraph = (value, index) => {
      const isHeading = !heading && index === 0;
      const pagination = isHeading ? "<" + prefix + "keepNext/><" + prefix + "pageBreakBefore/>" : "<" + prefix + "keepLines/>";
      const emphasis = isHeading ? "<" + prefix + "rPr><" + prefix + "b/></" + prefix + "rPr>" : "";
      return "<" + prefix + "p><" + prefix + "pPr>" + pagination + "</" + prefix + "pPr><" + prefix + "r>" + emphasis + "<" + prefix + 't xml:space="preserve">' + xmlEscape(value) + "</" + prefix + "t></" + prefix + "r></" + prefix + "p>";
    };
    const lines = heading ? additional : ["References", ...additional];
    inserted = lines.length;
    getPatches("word/document.xml").push({ start: offset, end: offset, text: lines.map(paragraph).join("") });
  }
  for (const [node, value] of nodeValues) {
    const source2 = base.parsed.get(value.part).source;
    const opening2 = source2.slice(node.start, node.openEnd);
    const hasWhitespace = /^\s|\s$/u.test(value.text);
    const open = hasWhitespace && !/\bxml:space\s*=/u.test(opening2) ? opening2.slice(0, -1) + ' xml:space="preserve">' : opening2;
    getPatches(value.part).push({
      start: node.start,
      end: node.closeStart,
      text: open + xmlEscape(value.text)
    });
  }
  const outputParts = { ...base.parts };
  for (const [part, changes] of patches) {
    let source2 = base.parsed.get(part).source;
    let boundary = source2.length;
    for (const patch2 of changes.sort((a, b) => b.start - a.start || b.end - a.end)) {
      ensure(patch2.end <= boundary, "overlapping_document_edits", "Rescan the current document.");
      source2 = source2.slice(0, patch2.start) + patch2.text + source2.slice(patch2.end);
      boundary = patch2.start;
    }
    outputParts[part] = bytes(source2);
  }
  const result = pack(outputParts);
  const output = inspect(result);
  ensure(
    Object.keys(output.parts).length === Object.keys(base.parts).length && Object.entries(base.parts).every(
      ([name, value]) => patches.has(name) || sha(value) === sha(output.parts[name])
    ) && JSON.stringify(output.counts) === JSON.stringify(base.counts),
    "docx_preservation_failed",
    "Inspect the citation locations in Word and rescan."
  );
  for (const [index, paragraph] of base.paragraphs.entries()) {
    const previousRefIndex = plan.bibliographyParagraphs.indexOf(index);
    const expected = referenceSet.has(index) && previousRefIndex > 0 ? plan.bibliography[previousRefIndex - 1] ?? "" : expectedParagraph(
      paragraph,
      edits.filter((item) => item.paragraph === index)
    );
    ensure(
      output.paragraphs[index + (index >= insertionIndex ? inserted : 0)]?.text === expected,
      "docx_validation_failed",
      "Open the source DOCX and check the reported citation and bibliography locations."
    );
  }
  const expectedBibliography = heading ? additional : additional.length ? ["References", ...additional] : [];
  ensure(
    output.paragraphs.slice(insertionIndex, insertionIndex + inserted).map((item) => item.text).join("\n") === expectedBibliography.join("\n"),
    "docx_bibliography_validation_failed",
    "Check the intended bibliography structure in Word."
  );
  return {
    data: result,
    validation: {
      ...output.counts,
      paragraphs: output.paragraphs.length,
      unchanged_parts: Object.keys(base.parts).length - patches.size
    }
  };
}

// src/documents/markdown.ts
var OPEN = "<!-- med-ref:references -->";
var CLOSE = "<!-- /med-ref:references -->";
function inline(text2) {
  const ranges = [];
  const add = (start, end, reason) => ranges.push({ start, end, reason });
  for (const match of text2.matchAll(
    /\\[\[\]()$`]|<(?!!--)[^>\n]+>|<!--[\s\S]*?-->|\\\([^\n]*?\\\)|\\\[[\s\S]*?\\\]|\${1,2}[^\n$]+\${1,2}/gu
  )) {
    add(match.index, match.index + match[0].length, "markdown_inline");
  }
  for (let index = 0; index < text2.length; ) {
    if (text2[index] === "`" && text2[index - 1] !== "\\") {
      const length = text2.slice(index).match(/^`+/u)[0].length;
      const closes = new RegExp("(?<!`)`{" + length + "}(?!`)", "gu");
      closes.lastIndex = index + length;
      const end = closes.exec(text2);
      if (end) {
        add(index, end.index + length, "markdown_code");
        index = end.index + length;
        continue;
      }
      index += length;
      continue;
    }
    if (text2[index] === "[" && text2[index - 1] !== "\\") {
      const label2 = text2.slice(index).match(/^\[(?:[^\[\]\n]|\[[^\[\]\n]*\])*\]\(/u);
      if (label2) {
        let nesting = 1;
        let end = index + label2[0].length;
        while (end < text2.length && nesting) {
          if (text2[end] === "\\") end++;
          else if (text2[end] === "(") nesting++;
          else if (text2[end] === ")") nesting--;
          end++;
        }
        if (!nesting) {
          add(index, end, "markdown_link");
          index = end;
          continue;
        }
      }
    }
    index++;
  }
  return ranges;
}
function scan(data) {
  const source2 = utf8(data);
  const paragraphs = [];
  const regionMarkers = [];
  const refs = /* @__PURE__ */ new Set();
  let fence;
  let math = false;
  let current;
  function push() {
    if (!current) return;
    current.protected = inline(current.text);
    paragraphs.push(current);
    current = void 0;
  }
  for (const match of source2.matchAll(/[^\n]*(?:\n|$)/gu)) {
    if (!match[0]) continue;
    const line = match[0].replace(/\r?\n$/u, "");
    const trimmed = line.replace(/^\uFEFF/u, "");
    const marker = trimmed.match(/^ {0,3}(`{3,}|~{3,})/u)?.[1];
    if (marker && (!fence || marker[0] === fence[0] && marker.length >= fence.length && trimmed.trim() === marker)) {
      push();
      fence = fence ? void 0 : marker;
      continue;
    }
    if (fence) continue;
    if (/^\s*\$\$\s*$/u.test(line)) {
      push();
      math = !math;
      continue;
    }
    if (math || /^(?: {4}|\t)\S/u.test(line)) {
      push();
      continue;
    }
    const ref = line.match(/^ {0,3}\[([^\]]+)\]:\s+\S/u);
    if (ref) {
      push();
      refs.add(ref[1].toLowerCase());
      continue;
    }
    if (trimmed.trim() === OPEN || trimmed.trim() === CLOSE) {
      push();
      regionMarkers.push({
        type: trimmed.trim() === OPEN ? "open" : "close",
        start: match.index,
        end: match.index + match[0].length
      });
      continue;
    }
    if (!trimmed.trim()) {
      push();
      continue;
    }
    const offset = match.index + (line.startsWith("\uFEFF") ? 1 : 0);
    const table = /^\s*\|/u.test(trimmed);
    const separate = table || /^(?:\s*#{1,6}\s| {0,3}(?:[-*+]|\d+\.)\s)/u.test(trimmed);
    if (separate) push();
    if (current) current.text += source2.slice(current.offset + current.text.length, offset) + trimmed;
    else
      current = {
        part: "markdown",
        location: String(paragraphs.length),
        offset,
        kind: table ? "table" : "body",
        text: trimmed,
        protected: []
      };
    if (separate) push();
  }
  push();
  for (const paragraph of paragraphs) {
    for (const match of paragraph.text.matchAll(/!?\[([^\]\n]+)\](?:\[([^\]\n]*)\])?/gu)) {
      if (refs.has((match[2] || match[1]).toLowerCase())) {
        paragraph.protected.push({
          start: match.index,
          end: match.index + match[0].length,
          reason: "markdown_reference_link"
        });
      }
    }
  }
  return { source: source2, paragraphs, regionMarkers };
}
function scanMarkdown(data) {
  return scan(data).paragraphs.map(({ offset, ...paragraph }) => paragraph);
}
function applyMarkdown(data, plan, edits) {
  const base = scan(data);
  const newline = base.source.includes("\r\n") ? "\r\n" : "\n";
  const patches = edits.map((item) => {
    const offset = base.paragraphs[item.paragraph].offset;
    return { start: offset + item.start, end: offset + item.end, text: item.text };
  });
  if (plan.bibliography.length || plan.bibliographyParagraphs.length) {
    const selected = plan.bibliographyParagraphs.map((index) => base.paragraphs[index]);
    const blocks = plan.bibliography.map((line) => line + newline).join("");
    if (base.regionMarkers.length) {
      const [open, close] = base.regionMarkers;
      ensure(
        base.regionMarkers.length === 2 && open.type === "open" && close.type === "close" && close.start >= open.end,
        "invalid_bibliography_region",
        "Use a single complete med-ref bibliography region."
      );
      patches.push({ start: open.end, end: close.start, text: blocks });
    } else if (selected.length) {
      const head = selected[0];
      const last = selected.at(-1);
      const start = head.offset + head.text.length;
      patches.push({
        start,
        end: last.offset + last.text.length,
        text: newline + newline + OPEN + newline + blocks + CLOSE
      });
    } else {
      const separator = !base.source || base.source.endsWith(newline + newline) ? "" : base.source.endsWith(newline) ? newline : newline + newline;
      patches.push({
        start: base.source.length,
        end: base.source.length,
        text: separator + "## References" + newline + newline + OPEN + newline + blocks + CLOSE + newline
      });
    }
  }
  let result = base.source;
  let boundary = result.length;
  for (const patch2 of patches.sort((a, b) => b.start - a.start || b.end - a.end)) {
    ensure(
      patch2.end <= boundary,
      "overlapping_document_edits",
      "Rescan the manuscript and use a separate reference section."
    );
    result = result.slice(0, patch2.start) + patch2.text + result.slice(patch2.end);
    boundary = patch2.start;
  }
  const output = scan(bytes(result));
  const referenceSet = new Set(plan.bibliographyParagraphs.slice(1));
  const expected = base.paragraphs.filter((_, i2) => !referenceSet.has(i2)).map(
    (paragraph) => expectedParagraph(
      paragraph,
      edits.filter((item) => base.paragraphs[item.paragraph] === paragraph)
    )
  );
  let next = 0;
  for (const paragraph of output.paragraphs) if (paragraph.text === expected[next]) next++;
  ensure(
    next === expected.length,
    "markdown_validation_failed",
    "Check the citation or bibliography boundaries in Markdown."
  );
  for (const item of plan.bibliography)
    ensure(result.includes(item), "markdown_bibliography_validation_failed", "Rebuild the bibliography.");
  return {
    data: bytes(result),
    validation: { paragraphs: output.paragraphs.length, preserved_ranges: expected.length }
  };
}

// src/documents/documents.ts
var MANUSCRIPT_MAX = 64 * 1024 * 1024;
var SEPARATORS = /[\u00b7\u0387\u2022\u2024\u2027\u2219\u22c5\u25cf\u30fb\u318d\uff65]|&#(?:0*(?:183|903|8226|8228|8231|8729|8901|9679|12539|12685|65381)|x0*(?:b7|387|2022|2024|2027|2219|22c5|25cf|30fb|318d|ff65));/iu;
var textPart = /\.(?:xml|rels|hpf|rdf|txt|svg|html|htm|json|md|vml|xsl|css|csv)$/iu;
function childEnv() {
  const allowed = [
    "PATH",
    "HOME",
    "USERPROFILE",
    "SYSTEMROOT",
    "WINDIR",
    "LANG",
    "LC_ALL",
    "TMPDIR",
    "TEMP",
    "TMP",
    "COMSPEC"
  ];
  return Object.fromEntries(
    allowed.flatMap((key3) => process.env[key3] === void 0 ? [] : [[key3, process.env[key3]]])
  );
}
function run(path, args, cwd, input2) {
  return new Promise((resolve, reject) => {
    const child2 = execFile(
      path,
      args,
      {
        cwd,
        env: childEnv(),
        encoding: "utf8",
        timeout: 9e4,
        maxBuffer: 32 * 1024 * 1024,
        windowsHide: true
      },
      (error, stdout) => error ? reject(
        new Fault(
          "worker_execution_failed",
          "Check the local document worker and retry with a fresh copy."
        )
      ) : resolve(stdout)
    );
    child2.stdin?.on("error", () => {
    });
    child2.stdin?.end(input2 ? JSON.stringify(input2) : void 0, "utf8");
  });
}
var Documents = class {
  constructor(home, assets2) {
    this.home = home;
    this.assets = assets2;
  }
  home;
  assets;
  async temporary(work) {
    const base = await privateDir(join(this.home, "work"));
    const folder = await mkdtemp(join(base, "document-"));
    try {
      return await work(folder);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }
  async python(folder, payload) {
    const path = await optionalExecutable("MED_REF_PYTHON");
    ensure(
      path,
      "python_worker_unconfigured",
      "Set MED_REF_PYTHON to a dedicated Python with python-hwpx 7.3.1 installed."
    );
    const output = await run(
      path,
      ["-I", fileURLToPath(new URL("workers/hwpx.py", this.assets))],
      folder,
      payload
    );
    let response;
    try {
      response = JSON.parse(output);
    } catch {
      throw new Fault("hwpx_worker_failed", "Check the pinned python-hwpx installation.");
    }
    ensure(
      !response.error,
      response.error ?? "hwpx_worker_failed",
      "Check the document in Hancom and retry with an editable HWPX copy."
    );
    return response;
  }
  async doctor() {
    const check = async (work) => {
      try {
        return { available: true, version: await work() };
      } catch (error) {
        return { available: false, ...failure(error) };
      }
    };
    const [hwpx, doc] = await Promise.all([
      check(async () => (await this.python(this.home, { operation: "probe" })).version ?? ""),
      check(async () => {
        const path = await optionalExecutable("MED_REF_SOFFICE");
        ensure(
          path,
          "doc_converter_unconfigured",
          "Set MED_REF_SOFFICE to LibreOffice or save an editable DOCX in Word."
        );
        const output = await run(path, ["--version"], this.home);
        return output.match(/LibreOffice(?:\s+Community)?\s+[\d.]+/iu)?.[0] ?? "LibreOffice";
      })
    ]);
    return { md: { available: true }, docx: { available: true }, doc, hwpx, hwp: hwpx };
  }
  async office(data, folder) {
    const soffice = await optionalExecutable("MED_REF_SOFFICE");
    ensure(
      soffice,
      "doc_converter_unconfigured",
      "Set MED_REF_SOFFICE to LibreOffice or select a DOCX saved in Word."
    );
    const source2 = join(folder, "source.doc");
    const profile = join(folder, "profile");
    await mkdir(join(profile, "user"), { recursive: true });
    await writeFile(
      join(profile, "user", "registrymodifications.xcu"),
      '<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item><item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>0</value></prop></item></oor:items>'
    );
    await writeFile(source2, data, { mode: 384 });
    const version = (await run(soffice, ["--version"], folder)).match(/LibreOffice(?:\s+Community)?\s+[\d.]+/iu)?.[0] ?? "LibreOffice";
    await run(
      soffice,
      [
        "-env:UserInstallation=" + pathToFileURL(profile).href,
        "--headless",
        "--norestore",
        "--nodefault",
        "--convert-to",
        "docx:Office Open XML Text",
        "--outdir",
        folder,
        source2
      ],
      folder
    );
    const output = await stableFile(join(folder, "source.docx"), MANUSCRIPT_MAX).catch(() => null);
    ensure(output, "doc_conversion_failed", "Open the original in Word or LibreOffice and save a DOCX copy.");
    return { data: output.bytes, version };
  }
  async scan(path) {
    const suffix = extname(path).toLowerCase().slice(1);
    ensure(
      ["docx", "doc", "hwpx", "hwp", "md", "markdown"].includes(suffix),
      "unsupported_manuscript_format",
      "Select a DOCX, DOC, HWPX, HWP, or Markdown file."
    );
    const format = suffix === "markdown" ? "md" : suffix;
    const source2 = await stableFile(path, MANUSCRIPT_MAX);
    let data = source2.bytes;
    const outputFormat = format === "doc" ? "docx" : format === "hwp" ? "hwpx" : format;
    let conversion = null;
    let paragraphs;
    if (format === "doc") {
      ensure(
        source2.bytes.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex")),
        "invalid_doc_input",
        "Choose a binary Word DOC file or a DOCX saved in Word."
      );
      const result = await this.temporary((folder) => this.office(data, folder));
      data = result.data;
      conversion = {
        tool: "libreoffice",
        version: result.version,
        warnings: ["doc_conversion_visual_comparison_required"]
      };
      paragraphs = scanDocx(data);
    } else if (outputFormat === "hwpx") {
      const result = await this.temporary(async (folder) => {
        if (format === "hwpx") archive(data);
        else
          ensure(
            source2.bytes.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex")),
            "invalid_hwp5_input",
            "Choose an HWP 5.0 document or an editable HWPX copy."
          );
        const input2 = join(folder, "source." + format);
        const target = join(folder, "baseline.hwpx");
        await writeFile(input2, data, { mode: 384 });
        const response = await this.python(folder, {
          operation: format === "hwp" ? "convert" : "scan",
          source: input2,
          target
        });
        return { response, data: format === "hwp" ? (await stableFile(target, MANUSCRIPT_MAX)).bytes : data };
      });
      data = result.data;
      paragraphs = result.response.paragraphs ?? [];
      if (format === "hwp")
        conversion = {
          tool: "python-hwpx",
          version: result.response.version ?? "",
          warnings: result.response.warnings ?? []
        };
    } else {
      paragraphs = format === "md" ? scanMarkdown(data) : scanDocx(data);
    }
    const baselineHash = sha(data);
    if (conversion) {
      const base = await privateDir(join(this.home, "baselines"));
      const target = join(base, baselineHash + "." + outputFormat);
      const pending = join(base, id() + ".tmp");
      try {
        await writeFile(pending, data, { flag: "wx", mode: 384 });
        await rename(pending, target);
      } finally {
        await rm(pending, { force: true });
      }
    }
    return { format, outputFormat, hash: source2.hash, baselineHash, paragraphs, conversion };
  }
  async apply(path, scan2, plan) {
    const source2 = await stableFile(path, MANUSCRIPT_MAX);
    ensure(
      source2.hash === scan2.hash,
      "manuscript_changed",
      "Rescan the current manuscript before exporting."
    );
    const edits = validatePlan(scan2, plan);
    let data = source2.bytes;
    if (scan2.conversion) {
      const baseline = join(this.home, "baselines", scan2.baselineHash + "." + scan2.outputFormat);
      data = (await stableFile(baseline, MANUSCRIPT_MAX)).bytes;
      ensure(
        sha(data) === scan2.baselineHash,
        "conversion_baseline_changed",
        "Rescan to create a new conversion baseline."
      );
    }
    let result;
    if (scan2.outputFormat === "docx") result = applyDocx(data, plan, edits);
    else if (scan2.outputFormat === "md") result = applyMarkdown(data, plan, edits);
    else
      result = await this.temporary(async (folder) => {
        const original = join(folder, "source.hwpx");
        const target = join(folder, "output.hwpx");
        await writeFile(original, data, { mode: 384 });
        const response = await this.python(folder, {
          operation: "apply",
          source: original,
          target,
          edits,
          bibliography: plan.bibliography,
          bibliographyParagraphs: plan.bibliographyParagraphs
        });
        return {
          data: (await stableFile(target, MANUSCRIPT_MAX)).bytes,
          validation: response.validation ?? {}
        };
      });
    assertOutputText(result.data, scan2.outputFormat);
    ensure(
      (await stableFile(path, MANUSCRIPT_MAX)).hash === scan2.hash,
      "manuscript_changed",
      "Rescan the current manuscript before exporting."
    );
    return {
      ...result,
      extension: scan2.outputFormat,
      conversion: scan2.conversion,
      visual_status: "requires_local_inspection"
    };
  }
};
function assertOutputText(data, extension) {
  const text2 = ["docx", "hwpx"].includes(extension) ? Object.entries(archive(data)).filter(([name]) => textPart.test(name)).map(([, value]) => {
    try {
      return utf8(value);
    } catch {
      throw new Fault("unverified_package_encoding", "Save a UTF-8 compatible copy in its editor.");
    }
  }) : [utf8(data)];
  ensure(
    text2.every((value) => !SEPARATORS.test(value)),
    "prohibited_separator_in_output",
    "Replace prohibited separator characters in the selected source before exporting."
  );
}

// src/indexing/extractor.ts
import { Worker as Worker2 } from "node:worker_threads";

// src/indexing/pdf-types.ts
var EXTRACTOR = "pdfjs-4.10.38-med-ref-3";
var PDF_MAX = 128 * 1024 * 1024;

// src/indexing/extractor.ts
var Extractor = class {
  constructor(assets2) {
    this.assets = assets2;
  }
  assets;
  workers = /* @__PURE__ */ new Set();
  async extract(bytes2, signal) {
    ensure(bytes2.length <= PDF_MAX, "file_size_limit", "Select a smaller PDF.");
    ensure(!signal?.aborted, "job_interrupted", "Resume the job from the last saved file.");
    const copy = Uint8Array.from(bytes2);
    const worker = new Worker2(new URL("workers/pdf.mjs", this.assets), {
      workerData: { bytes: copy, assets: this.assets.href },
      transferList: [copy.buffer],
      execArgv: [],
      stdout: true,
      stderr: true,
      resourceLimits: { maxOldGenerationSizeMb: 384 }
    });
    worker.stdout.resume();
    worker.stderr.resume();
    this.workers.add(worker);
    return new Promise((resolve, reject) => {
      const stop = () => finish(new Fault("job_interrupted", "Resume the job from the last saved file."));
      const timer = setTimeout(
        () => finish(new Fault("pdf_timeout", "Check the PDF and retry the file.")),
        12e4
      );
      const finish = (error, result) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
        this.workers.delete(worker);
        void worker.terminate();
        if (result) resolve(result);
        else reject(error);
      };
      signal?.addEventListener("abort", stop, { once: true });
      worker.once("message", ({ result, code }) => {
        finish(new Fault(code ?? "pdf_worker_failed", "Check the PDF and retry the job."), result);
      });
      worker.once("error", () => finish(new Fault("pdf_worker_failed", "Run doctor and retry extraction.")));
      worker.once(
        "exit",
        () => finish(new Fault("pdf_worker_stopped", "Restart the server and resume the job."))
      );
    });
  }
  async close() {
    await Promise.all([...this.workers].map((worker) => worker.terminate()));
  }
};

// src/indexing/indexer.ts
import { lstat, readdir } from "node:fs/promises";
import { extname as extname2, join as join3, relative } from "node:path";

// src/indexing/windows-availability.ts
import { execFile as execFile2 } from "node:child_process";
import { isAbsolute, join as join2 } from "node:path";
var PROBE_TIMEOUT_MS = 1e4;
var POWERSHELL_PROBE = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
$paths = [Console]::In.ReadToEnd() | ConvertFrom-Json
foreach ($path in $paths) {
  try {
    $attr = [int][IO.File]::GetAttributes($path)
    if ((($attr -band 0x1000) -ne 0) -or (($attr -band 0x00400000) -ne 0)) { 'o' } else { 'r' }
  } catch {
    'u'
  }
}
`;
async function windowsFileAvailability(paths) {
  if (process.platform !== "win32" || !paths.length) return paths.map(() => "ready");
  const systemRoot = process.env.SystemRoot || "C:\\Windows";
  if (!isAbsolute(systemRoot)) return paths.map(() => "unknown");
  const powershell = join2(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const payload = Buffer.from(JSON.stringify(paths), "utf8");
  return new Promise((resolve) => {
    const child2 = execFile2(
      powershell,
      ["-NoProfile", "-NonInteractive", "-NoLogo", "-Command", POWERSHELL_PROBE],
      {
        windowsHide: true,
        timeout: PROBE_TIMEOUT_MS,
        env: { SystemRoot: systemRoot, WINDIR: systemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP }
      },
      (error, stdout) => {
        const marks = error ? "" : stdout.replace(/\s+/gu, "");
        if (error || marks.length !== paths.length || /[^rou]/u.test(marks)) {
          resolve(paths.map(() => "unknown"));
          return;
        }
        resolve(
          marks.split("").map((mark) => mark === "r" ? "ready" : mark === "o" ? "offline" : "unknown")
        );
      }
    );
    const stdin = child2.stdin;
    if (stdin) {
      stdin.on("error", () => {
      });
      stdin.end(payload);
    }
  });
}

// src/indexing/indexer.ts
function normalizedText(raw) {
  let text2 = "";
  const ranges = [];
  const tokens = new RegExp("\\p{L}-[ \\t]*\\r?\\n[ \\t]*(?=\\p{L})|\\s+|[^\\s][\\p{M}]*", "gu");
  for (const match of raw.matchAll(tokens)) {
    const original = match[0];
    const start = text2.length;
    text2 += /^\s/u.test(original) ? " " : /-\s*\n/u.test(original) ? original[0].normalize("NFKC") : original.normalize("NFKC");
    const previous = ranges.at(-1);
    const width = text2.length - start;
    if (previous && previous[1] === start && previous[3] === match.index && width === original.length && previous[1] - previous[0] === previous[3] - previous[2]) {
      previous[1] = text2.length;
      previous[3] = match.index + original.length;
    } else {
      ranges.push([start, text2.length, match.index, match.index + original.length]);
    }
  }
  return { text: text2, ranges };
}
function passages(text2) {
  const result = [];
  let start = 0;
  for (const paragraph of text2.split(/\n{2,}/u)) {
    for (let index = 0; index < paragraph.length; index += 750) {
      const normalized = normalizedText(paragraph.slice(index, index + 900)).text.trim();
      if (normalized) result.push({ start: start + index, text: normalized });
    }
    start += paragraph.length + (text2.slice(start + paragraph.length).match(/^\n{2,}/u)?.[0].length ?? 0);
  }
  return result;
}
var Indexer = class {
  constructor(store, jobs, catalog2, extractor) {
    this.store = store;
    this.jobs = jobs;
    this.catalog = catalog2;
    this.extractor = extractor;
    jobs.on("index", (job, context) => this.run(job, context));
  }
  store;
  jobs;
  catalog;
  extractor;
  register(grantId, recursive = true) {
    const grant = this.store.grant(grantId, "library");
    const roots = this.store.all(
      "SELECT g.id,g.path,r.recursive FROM roots r JOIN grants g ON g.id=r.id WHERE g.active=1"
    );
    const parent = roots.find(
      (root) => root.id !== grantId && root.recursive && inside(root.path, grant.path)
    );
    if (parent) return { root_id: parent.id, job_id: this.refresh(parent.id), covered_by_parent: true };
    this.store.run(
      "INSERT INTO roots(id,recursive) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET recursive=excluded.recursive",
      grantId,
      recursive ? 1 : 0
    );
    const jobId = this.refresh(grantId);
    return { root_id: grantId, job_id: jobId, covered_by_parent: false };
  }
  refresh(rootId, force = false) {
    this.store.grant(rootId, "library");
    ensure(
      this.store.one("SELECT id FROM roots WHERE id=?", rootId),
      "root_not_registered",
      "Register the selected library folder first."
    );
    const jobId = this.jobs.enqueue("index", rootId, { force });
    this.jobs.kick();
    return jobId;
  }
  roots() {
    return this.store.all(
      "SELECT r.* FROM roots r JOIN grants g ON g.id=r.id WHERE g.active=1 ORDER BY r.id"
    );
  }
  statusIncomplete() {
    return this.roots().some((root) => root.status !== "ready") || Boolean(
      this.store.one(
        "SELECT 1 FROM jobs j JOIN grants g ON g.id=j.target WHERE g.active=1 AND j.kind='index' AND j.state IN ('queued','running','paused') LIMIT 1"
      )
    );
  }
  async walk(root, recursive, context) {
    const names = [];
    let skippedLinks = 0;
    let incomplete = false;
    const directories = [root];
    while (directories.length) {
      context.check();
      const name = directories.pop();
      const entries = await exactPath(name, "directory").then((path) => readdir(path, { withFileTypes: true })).catch(() => null);
      if (!entries) {
        incomplete = true;
        continue;
      }
      for (const item of entries) {
        if (item.isSymbolicLink()) {
          skippedLinks++;
          continue;
        }
        if (item.isDirectory() && recursive) directories.push(join3(name, item.name));
        if (item.isFile() && extname2(item.name).toLowerCase() === ".pdf")
          names.push(relative(root, join3(name, item.name)));
      }
      ensure(
        names.length <= 1e5 && directories.length <= 1e5,
        "root_size_limit",
        "Divide the PDF folder into smaller registered roots."
      );
    }
    return { names, incomplete, skippedLinks };
  }
  async run(job, context) {
    const root = this.store.one("SELECT * FROM roots WHERE id=?", job.target);
    const grant = this.store.grant(root.id, "library");
    const force = fromJson(job.payload).force;
    const list2 = await this.walk(grant.path, Boolean(root.recursive), context);
    if (list2.incomplete && list2.names.length === 0) {
      this.store.run("UPDATE roots SET status='offline' WHERE id=?", root.id);
      ensure(false, "root_offline", "Reconnect the selected folder and resume the job.");
    }
    const generation = root.generation + 1;
    this.store.tx(() => {
      context.check();
      for (const name of list2.names)
        this.store.run(
          "INSERT OR IGNORE INTO job_items(job_id,name,state) VALUES (?,?,'pending')",
          job.id,
          name
        );
    });
    list2.names.sort();
    const batchSize = 512;
    let availability = [];
    for (const [index, name] of list2.names.entries()) {
      context.check();
      if (process.platform === "win32" && index % batchSize === 0) {
        const batch = list2.names.slice(index, index + batchSize).map((file) => join3(grant.path, file));
        availability = await windowsFileAvailability(batch);
        context.check();
      }
      const item = this.store.one(
        "SELECT state FROM job_items WHERE job_id=? AND name=?",
        job.id,
        name
      );
      const previous = this.store.one(
        "SELECT * FROM paths WHERE root_id=? AND name=?",
        root.id,
        name
      );
      let status = "ready";
      let currentStamp = null;
      let hash2 = null;
      let result;
      let pageCount = 0;
      try {
        const storage = availability[index % batchSize];
        ensure(
          storage !== "offline",
          "pdf_placeholder",
          "Make the PDF available offline before indexing it."
        );
        ensure(
          storage !== "unknown",
          "pdf_attributes_unavailable",
          "Check the Windows file attributes and PowerShell availability."
        );
        const path = await resolveChild(grant.path, name);
        const stat = await lstat(path, { bigint: true });
        currentStamp = stamp(stat);
        ensure(
          process.platform === "win32" || stat.size === 0n || stat.blocks > 0n,
          "pdf_placeholder",
          "Make the PDF available offline before indexing it."
        );
        const known = previous?.hash && this.store.one(
          "SELECT page_count FROM blobs WHERE hash=? AND extractor=?",
          previous.hash,
          EXTRACTOR
        );
        if ((!force || item.state === "ready") && known && previous.stamp === currentStamp && previous.status === "ready") {
          hash2 = previous.hash;
          pageCount = known.page_count;
        } else {
          let file;
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              file = await stableFile(path, PDF_MAX, grant.path);
              break;
            } catch (error) {
              if (failure(error).code !== "file_changed" || attempt) throw error;
            }
          }
          hash2 = file.hash;
          currentStamp = file.stamp;
          const cached = this.store.one(
            "SELECT page_count FROM blobs WHERE hash=? AND extractor=?",
            hash2,
            EXTRACTOR
          );
          if (cached) pageCount = cached.page_count;
          else {
            result = await this.extractor.extract(file.bytes, context.signal);
            pageCount = result.pages.length;
          }
        }
      } catch (error) {
        const issue = failure(error);
        if (context.signal.aborted) context.check();
        status = issue.code === "operation_failed" ? "pdf_inaccessible" : issue.code;
        hash2 = null;
      }
      this.store.tx(() => {
        context.check();
        this.store.grant(root.id, "library");
        if (result && hash2) this.saveBlob(hash2, result, false);
        this.store.run(
          `INSERT INTO paths VALUES (?,?,?,?,?,?) ON CONFLICT(root_id,name)
          DO UPDATE SET stamp=excluded.stamp,hash=coalesce(excluded.hash,paths.hash),generation=excluded.generation,status=excluded.status`,
          root.id,
          name,
          currentStamp,
          hash2,
          generation,
          status
        );
        this.store.run(
          "UPDATE job_items SET state=?,page_count=?,extracted=max(extracted,?) WHERE job_id=? AND name=?",
          status,
          pageCount,
          result ? 1 : 0,
          job.id,
          name
        );
      });
    }
    return this.store.tx(() => {
      context.check();
      if (!list2.incomplete)
        this.store.run(
          "UPDATE paths SET status='missing' WHERE root_id=? AND generation<?",
          root.id,
          generation
        );
      const failed = this.store.one(
        "SELECT COUNT(*) n FROM job_items WHERE job_id=? AND state<>'ready'",
        job.id
      ).n;
      const state = list2.incomplete || failed ? "incomplete" : "ready";
      this.store.run(
        "UPDATE roots SET status=?,generation=?,finished=? WHERE id=?",
        state,
        generation,
        now(),
        root.id
      );
      const counts = this.store.one(
        `SELECT
        COUNT(*) AS files, COUNT(DISTINCT p.hash) AS contents,
        COUNT(DISTINCT CASE WHEN b.status IN ('ambiguous','compound_candidate') THEN b.hash END) AS ambiguous,
        COUNT(DISTINCT CASE WHEN b.status='unidentified' THEN b.hash END) AS unidentified,
        COUNT(DISTINCT CASE WHEN b.status='compound_candidate' THEN b.hash END) AS compound_candidates,
        COUNT(DISTINCT CASE WHEN b.status='image_only' THEN b.hash END) AS image_only
        FROM paths p JOIN blobs b ON b.hash=p.hash WHERE p.root_id=? AND p.status='ready'`,
        root.id
      );
      const versions2 = this.store.one(
        `SELECT COUNT(DISTINCT l.version_id) n FROM file_links l
        JOIN paths p ON p.hash=l.hash WHERE p.root_id=? AND p.status='ready' AND l.status IN ('matched','confirmed')`,
        root.id
      ).n;
      const progress = this.store.one(
        "SELECT coalesce(sum(page_count),0) pages,coalesce(sum(extracted),0) extracted FROM job_items WHERE job_id=?",
        job.id
      );
      return {
        ...counts,
        ...progress,
        discovered: list2.names.length,
        versions: versions2,
        duplicate_paths: counts.files - counts.contents,
        failed,
        skipped_links: list2.skippedLinks,
        incomplete: state !== "ready"
      };
    });
  }
  saveBlob(hash2, result, cached) {
    const recognized = this.store.one("SELECT 1 FROM blobs WHERE hash=? AND extractor=?", hash2, EXTRACTOR);
    if (recognized) return;
    this.store.run(
      `INSERT INTO blobs VALUES (?,?,?,?,?,?) ON CONFLICT(hash) DO UPDATE SET
      extractor=excluded.extractor,page_count=excluded.page_count,status=excluded.status,identity=excluded.identity`,
      hash2,
      EXTRACTOR,
      result.pages.length,
      "unidentified",
      json(result.identity),
      cached ? 1 : 0
    );
    this.store.run("DELETE FROM pages WHERE hash=?", hash2);
    this.store.run("DELETE FROM page_fts WHERE hash=?", hash2);
    this.store.run("DELETE FROM page_grams WHERE hash=?", hash2);
    for (const page2 of result.pages) {
      const normalized = normalizedText(page2.raw);
      this.store.run(
        "INSERT INTO pages VALUES (?,?,?,?,?,?,?)",
        hash2,
        page2.page,
        page2.label,
        page2.raw,
        normalized.text,
        json(normalized.ranges),
        page2.layout
      );
      for (const item of passages(page2.raw)) {
        this.store.run("INSERT INTO page_fts VALUES (?,?,?,?)", hash2, page2.page, item.start, item.text);
      }
      if (normalized.text.trim())
        this.store.run("INSERT INTO page_grams VALUES (?,?,?)", hash2, page2.page, normalized.text);
    }
    this.catalog.matchBlob(hash2, result.identity, result.pages.length);
  }
  page(link2, page2) {
    ensure(
      Number.isInteger(page2) && page2 >= link2.first_page && page2 <= link2.last_page,
      "invalid_page",
      "Use a physical page within the linked edition."
    );
    const item = this.store.one("SELECT * FROM pages WHERE hash=? AND page=?", link2.hash, page2);
    ensure(item, "page_unavailable", "Refresh the selected PDF index.");
    return item;
  }
  find(link2, queries, size2 = 8) {
    const matches = /* @__PURE__ */ new Map();
    for (const query of queries.slice(0, 8)) {
      const terms = query.normalize("NFKC").match(/[\p{L}\p{N}]+/gu)?.slice(0, 20) ?? [];
      if (!terms.length) continue;
      const fts = terms.map((term) => '"' + term + '"').join(" OR ");
      const hits = this.store.all(
        "SELECT page,start,bm25(page_fts) score FROM page_fts WHERE page_fts MATCH ? AND hash=? AND page BETWEEN ? AND ? ORDER BY score LIMIT ?",
        fts,
        link2.hash,
        link2.first_page,
        link2.last_page,
        size2 * 3
      );
      const grams = terms.filter((term) => term.length >= 3 && new RegExp("\\p{Script=Hangul}", "u").test(term)).map((term) => '"' + term + '"').join(" OR ");
      if (grams)
        hits.push(
          ...this.store.all(
            "SELECT page,0 start,bm25(page_grams) score FROM page_grams WHERE page_grams MATCH ? AND hash=? AND page BETWEEN ? AND ? ORDER BY score LIMIT ?",
            grams,
            link2.hash,
            link2.first_page,
            link2.last_page,
            size2
          )
        );
      if (!hits.length) {
        const literal = terms.join(" ");
        hits.push(
          ...this.store.all(
            `SELECT page,
          max(0,instr(lower(normalized),lower(?))-1) start, 0 score FROM pages
          WHERE hash=? AND page BETWEEN ? AND ? AND instr(lower(normalized),lower(?))>0 LIMIT ?`,
            literal,
            link2.hash,
            link2.first_page,
            link2.last_page,
            literal,
            size2
          )
        );
      }
      for (const hit of hits)
        if (!matches.has(hit.page) || matches.get(hit.page).score > hit.score) matches.set(hit.page, hit);
    }
    return [...matches.values()].sort((a, b) => a.score - b.score || a.page - b.page).slice(0, size2).map((hit) => ({ ...hit, data: this.page(link2, hit.page) }));
  }
  paths(hash2) {
    return this.store.all(
      `SELECT g.path root,p.name FROM paths p
      JOIN grants g ON g.id=p.root_id WHERE p.hash=? AND p.status='ready' AND g.active=1 ORDER BY p.root_id,p.name`,
      hash2
    );
  }
  async inspectBlob(hash2) {
    let changed = false;
    const paths = this.store.all(
      `SELECT g.path root,p.name FROM paths p
      JOIN grants g ON g.id=p.root_id WHERE p.hash=? AND g.active=1 ORDER BY p.root_id,p.name`,
      hash2
    );
    for (const item of paths) {
      try {
        const path = await resolveChild(item.root, item.name);
        if (process.platform === "win32") {
          if ((await windowsFileAvailability([path]))[0] !== "ready") continue;
        } else {
          const stat = await lstat(path, { bigint: true });
          if (stat.size > 0n && stat.blocks === 0n) continue;
        }
        if ((await stableFile(path, PDF_MAX, item.root)).hash === hash2) return "ready";
        changed = true;
      } catch {
      }
    }
    const cached = this.store.one("SELECT 1 FROM cache_files WHERE hash=? AND state='ready'", hash2);
    if (cached) {
      try {
        if ((await stableFile(join3(this.store.home, "public-pdf", hash2 + ".pdf"), PDF_MAX)).hash === hash2)
          return "ready";
        changed = true;
      } catch {
      }
    }
    return changed ? "changed" : "unavailable";
  }
  async checkBlob(hash2) {
    return await this.inspectBlob(hash2) === "ready";
  }
  localFiles(offset = 0, size2 = 30) {
    return this.store.all(
      `SELECT DISTINCT b.hash,
      b.page_count,b.status,b.identity FROM blobs b JOIN paths p ON p.hash=b.hash JOIN grants g ON g.id=p.root_id
      WHERE p.status='ready' AND g.active=1 ORDER BY b.hash LIMIT ? OFFSET ?`,
      size2,
      offset
    );
  }
};

// src/providers/catalog.ts
var refSchema = external_exports.object({
  type: external_exports.enum(["pmid", "doi", "pmcid", "isbn", "note", "local"]),
  value: external_exports.string().trim().min(1).max(400)
});
var publications = ["article", "standard", "patent", "book", "web", "thesis", "report", "other"];
var bibSchema = external_exports.object({
  title: external_exports.string().trim().min(1).max(2e3),
  kind: external_exports.enum(publications).default("article"),
  authors: external_exports.array(external_exports.string().max(500)).max(300).default([]),
  year: external_exports.string().max(20).optional(),
  journal: external_exports.string().max(500).optional(),
  journalAbbreviation: external_exports.string().max(500).optional(),
  language: external_exports.string().max(40).optional(),
  volume: external_exports.string().max(60).optional(),
  issue: external_exports.string().max(60).optional(),
  pages: external_exports.string().max(100).optional(),
  articleNumber: external_exports.string().max(100).optional(),
  publisher: external_exports.string().max(500).optional(),
  issn: external_exports.string().max(60).optional(),
  url: external_exports.string().max(1500).optional(),
  abstract: external_exports.string().max(5e4).optional(),
  identifiers: external_exports.array(refSchema).max(40).default([]),
  bibliographyOnly: external_exports.boolean().optional()
});
var eventSchema = external_exports.object({
  kind: external_exports.enum([
    "retracted_by",
    "retracts",
    "retracted_and_republished_in",
    "republished_from",
    "corrected_by",
    "corrects",
    "expression_of_concern",
    "expression_of_concern_for",
    "updated_by",
    "updates"
  ]),
  related: refSchema,
  detail: external_exports.string().max(2e3).default("")
});
var sourceRecordSchema = external_exports.object({
  bib: bibSchema,
  edition: external_exports.enum(["published", "preprint", "accepted", "republished", "notice", "unknown"]).default("unknown"),
  events: external_exports.array(eventSchema).max(100).default([]),
  key: external_exports.string().max(500).optional(),
  url: external_exports.string().max(1500).optional()
});
function reference(type, raw) {
  const value = compact(raw);
  switch (type) {
    case "doi": {
      const doi = value.replace(/^(?:doi\s*:?\s*|https?:\/\/(?:dx\.)?doi\.org\/)/iu, "").replace(/[.,;]+$/u, "").toLowerCase();
      return /^10\.\d{4,9}\/[a-z0-9._;():/+%~\-]+$/iu.test(doi) ? { type, value: doi } : null;
    }
    case "pmid": {
      const pmid = value.replace(/^pmid\s*:?\s*/iu, "");
      return /^\d{1,10}$/u.test(pmid) ? { type, value: pmid } : null;
    }
    case "pmcid": {
      const pmcid = value.toUpperCase();
      return /^PMC\d{1,10}$/u.test(pmcid) ? { type, value: pmcid } : null;
    }
    case "isbn": {
      const isbn = value.replace(/[\s-]/gu, "").toUpperCase();
      return /^(?:\d{9}[\dX]|\d{13})$/u.test(isbn) ? { type, value: isbn } : null;
    }
    default:
      return value.length > 0 && value.length <= 400 ? { type, value: key(value) } : null;
  }
}
function explicitReference(text2) {
  if (/^pmid(?:\s|:)/iu.test(text2)) return reference("pmid", text2);
  if (/^(?:doi(?:\s|:)|10\.\d{4,9}\/|https?:\/\/(?:dx\.)?doi\.org\/)/iu.test(text2))
    return reference("doi", text2);
  if (/^PMC\d/iu.test(text2)) return reference("pmcid", text2);
  if (/^isbn(?:\s|:)/iu.test(text2)) return reference("isbn", text2.replace(/^isbn\s*:?\s*/iu, ""));
  return null;
}
var sourceRank = {
  manual: 0,
  pubmed: 1,
  crossref: 2,
  openalex: 3,
  europepmc: 4,
  imported: 5,
  note: 5,
  pdf: 6
};
var strong = (bib) => bib.identifiers.filter((item) => !["note", "local"].includes(item.type));
var titleKey = (text2) => key(text2).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
var surname = (name) => titleKey(name).split(" ")[0] ?? "";
var versionSignature = (bib, edition) => sha(
  stable({
    title: titleKey(bib.title),
    surname: surname(bib.authors[0] ?? ""),
    year: bib.year,
    edition
  })
);
var relatedReverse = {
  retracts: "retracted_by",
  retracted_by: "retracts",
  retracted_and_republished_in: "republished_from",
  republished_from: "retracted_and_republished_in",
  corrected_by: "corrects",
  corrects: "corrected_by",
  expression_of_concern: "expression_of_concern_for",
  expression_of_concern_for: "expression_of_concern",
  updated_by: "updates",
  updates: "updated_by"
};
var live = `(EXISTS (SELECT 1 FROM paths p JOIN grants g ON g.id=p.root_id
  WHERE p.hash=l.hash AND p.status='ready' AND g.active=1)
  OR EXISTS (SELECT 1 FROM cache_files c WHERE c.hash=l.hash AND c.state='ready'))`;
var Catalog = class {
  constructor(store) {
    this.store = store;
  }
  store;
  decode(row) {
    return { id: row.id, workId: row.work_id, edition: row.edition, bib: fromJson(row.bib) };
  }
  version(versionId) {
    const row = this.store.one(
      "SELECT * FROM versions WHERE id=?",
      versionId
    );
    ensure(row, "unknown_version", "Resolve a reference or select an imported record.");
    return this.decode(row);
  }
  find(input2) {
    const ref = reference(input2.type, input2.value);
    if (!ref) return [];
    return this.store.all("SELECT v.* FROM identifiers i JOIN versions v ON v.id=i.version_id WHERE i.type=? AND i.value=? ORDER BY v.created, v.id", ref.type, ref.value).map((row) => this.decode(row));
  }
  save(input2, source2, options2 = {}) {
    return this.store.tx(() => this.put(input2, source2, options2));
  }
  put(input2, source2, options2 = {}) {
    const record = parse(sourceRecordSchema, input2);
    const bib = {
      ...record.bib,
      identifiers: record.bib.identifiers.flatMap((item) => reference(item.type, item.value) ?? [])
    };
    const found = new Map(
      strong(bib).flatMap((ref) => this.find(ref).map((version) => [version.id, version]))
    );
    const matches = [...found.values()].filter((version) => {
      if (version.edition !== "unknown" && record.edition !== "unknown" && version.edition !== record.edition)
        return false;
      if (titleKey(version.bib.title) !== titleKey(bib.title)) return false;
      if (version.bib.year && bib.year && version.bib.year !== bib.year) return false;
      if (version.bib.authors.length && bib.authors.length && surname(version.bib.authors[0]) !== surname(bib.authors[0]))
        return false;
      const yearCorroborates = !!version.bib.year && !!bib.year && version.bib.year === bib.year;
      const authorCorroborates = version.bib.authors.length > 0 && bib.authors.length > 0 && surname(version.bib.authors[0]) === surname(bib.authors[0]);
      if (!yearCorroborates && !authorCorroborates && (source2 === "note" || source2 === "manuscript"))
        return false;
      return !strong(bib).some((ref) => {
        const sameType = strong(version.bib).filter((item) => item.type === ref.type);
        return sameType.length && !sameType.some((item) => item.value === ref.value);
      });
    });
    const recordKey = record.key ?? sha(stable({ title: bib.title, refs: bib.identifiers, year: bib.year, edition: record.edition }));
    const existing = this.store.all(
      "SELECT version_id FROM records WHERE source=? AND key=?",
      source2,
      recordKey
    );
    let versionId = existing.length === 1 ? existing[0].version_id : !options2.distinct && matches.length === 1 ? matches[0].id : void 0;
    if (!versionId) {
      versionId = id();
      const earlier = record.events.find((event) => event.kind === "republished_from");
      const predecessor = earlier ? this.find(earlier.related) : [];
      const workId = predecessor.length === 1 ? predecessor[0].workId : id();
      this.store.run("INSERT OR IGNORE INTO works VALUES (?,?)", workId, now());
      this.store.run(
        "INSERT INTO versions VALUES (?,?,?,?,?,?)",
        versionId,
        workId,
        record.edition,
        json(bib),
        versionSignature(bib, record.edition),
        now()
      );
    }
    this.store.run(
      `INSERT INTO records VALUES (?,?,?,?,?,?,?) ON CONFLICT(version_id,source,key) DO UPDATE SET
      retrieved=excluded.retrieved,url=excluded.url,data=excluded.data,reason=excluded.reason`,
      versionId,
      source2,
      recordKey,
      now(),
      record.url ?? null,
      json(bib),
      options2.reason ?? "source_record"
    );
    for (const ref of bib.identifiers) {
      this.store.run("INSERT OR IGNORE INTO identifiers VALUES (?,?,?)", ref.type, ref.value, versionId);
    }
    const records = this.records(versionId).sort(
      (a, b) => (sourceRank[a.source] ?? 4) - (sourceRank[b.source] ?? 4) || b.retrieved - a.retrieved
    );
    const merged = { ...records[0].bib };
    for (const entry of records.slice(1)) {
      for (const [field2, value] of Object.entries(entry.bib)) {
        if (field2 === "identifiers") continue;
        const current = merged[field2];
        if (current === void 0 || current === "" || Array.isArray(current) && current.length === 0) {
          Object.assign(merged, { [field2]: value });
        }
      }
    }
    merged.identifiers = this.store.all(
      "SELECT type,value FROM identifiers WHERE version_id=? ORDER BY type,value",
      versionId
    );
    const existingVersion = this.version(versionId);
    const edition = existingVersion.edition === "unknown" ? record.edition : existingVersion.edition;
    this.store.run(
      "UPDATE versions SET bib=?, edition=?, signature=? WHERE id=?",
      json(merged),
      edition,
      versionSignature(merged, edition),
      versionId
    );
    for (const event of record.events) {
      const related = reference(event.related.type, event.related.value);
      if (related && !merged.identifiers.some((item) => item.type === related.type && item.value === related.value)) {
        this.store.run(
          `INSERT INTO events VALUES (?,?,?,?,?,?,?) ON CONFLICT(version_id,kind,relation,source)
          DO UPDATE SET retrieved=excluded.retrieved, detail=excluded.detail`,
          id(),
          versionId,
          event.kind,
          json(related),
          source2,
          now(),
          event.detail
        );
      }
    }
    this.matchPending(versionId);
    return this.version(versionId);
  }
  records(versionId) {
    return this.store.all("SELECT * FROM records WHERE version_id=? ORDER BY source,key", versionId).map(({ data, ...row }) => ({ ...row, bib: fromJson(data) }));
  }
  notes(label2) {
    return this.find({ type: "note", value: label2 });
  }
  events(versionId) {
    const version = this.version(versionId);
    const self = this.store.all(
      "SELECT kind,relation,source,detail FROM events WHERE version_id=? ORDER BY kind,relation,source",
      versionId
    );
    const primary = version.bib.identifiers.find((ref) => ref.type === "pmid" || ref.type === "doi");
    if (primary) {
      for (const ref of strong(version.bib)) {
        const incoming = this.store.all(
          "SELECT kind,version_id,source,detail FROM events WHERE relation=? AND version_id<>?",
          json(ref),
          versionId
        );
        for (const row of incoming) {
          const kind = relatedReverse[row.kind];
          const other = strong(this.version(row.version_id).bib).find((item) => item.type === ref.type) ?? strong(this.version(row.version_id).bib)[0];
          if (kind && other)
            self.push({ kind, relation: json(other), source: row.source, detail: row.detail });
        }
      }
    }
    const unique = new Map(self.map((item) => [stable(item), item]));
    return [...unique.values()].map(({ relation, ...row }) => ({
      ...row,
      related: fromJson(relation)
    }));
  }
  relationGraph(versionId, depth = 2) {
    const visited = /* @__PURE__ */ new Set();
    const queue = [{ versionId, depth }];
    const graph = [];
    while (queue.length && visited.size < 30) {
      const item = queue.shift();
      if (visited.has(item.versionId)) continue;
      visited.add(item.versionId);
      const events = this.events(item.versionId);
      graph.push({ version_id: item.versionId, events });
      if (item.depth > 0) {
        for (const event of events) {
          for (const related of this.find(event.related))
            queue.push({ versionId: related.id, depth: item.depth - 1 });
        }
      }
    }
    return graph;
  }
  activeLinks(versionId) {
    return this.store.all(
      "SELECT l.* FROM file_links l WHERE l.version_id=? AND l.status IN ('confirmed','matched') AND " + live + " ORDER BY l.method='human' DESC, l.hash, l.first_page",
      versionId
    );
  }
  attach(versionId, hash2, first, last, method) {
    this.version(versionId);
    const blob = this.store.one("SELECT page_count FROM blobs WHERE hash=?", hash2);
    ensure(
      blob && Number.isInteger(first) && Number.isInteger(last) && first >= 1 && last >= first && last <= blob.page_count,
      "invalid_page_range",
      "Use physical pages within the selected PDF."
    );
    this.store.run(
      "INSERT INTO file_links VALUES (?,?,?,?,?,?) ON CONFLICT(version_id,hash,first_page) DO UPDATE SET last_page=excluded.last_page,method=excluded.method,status=excluded.status WHERE file_links.method <> 'human' OR excluded.method = 'human'",
      versionId,
      hash2,
      first,
      last,
      method,
      method === "human" ? "confirmed" : "matched"
    );
  }
  matchPending(versionId) {
    const version = this.version(versionId);
    for (const ref of strong(version.bib)) {
      if (ref.type !== "doi" && ref.type !== "pmid" && ref.type !== "pmcid") continue;
      const rows = this.store.all(
        "SELECT hash, identity, page_count FROM blobs WHERE status IN ('unidentified','identified','ambiguous') AND identity LIKE ?",
        "%" + ref.value + "%"
      );
      for (const row of rows)
        this.matchBlob(row.hash, fromJson(row.identity), row.page_count, false);
    }
  }
  matchBlob(hash2, identity, count, generate = true) {
    if (identity.segmentStarts?.length || identity.imageOnly) {
      this.store.run("DELETE FROM file_links WHERE hash=? AND method='identity'", hash2);
      this.store.run(
        "UPDATE blobs SET status=? WHERE hash=?",
        identity.imageOnly ? "image_only" : "compound_candidate",
        hash2
      );
      return;
    }
    const lines = identity.header.split("\n").map((line) => line.trim()).filter(Boolean);
    const refs = [];
    const front = identity.citationBlock ?? identity.header;
    const header = front.slice(0, 4200);
    for (const match of header.matchAll(/(?:^|\n)\s*(PMID|DOI|PMCID)\s*:?\s*(\S+)/giu)) {
      const normalized = reference(match[1].toLowerCase(), match[2]);
      if (normalized && !refs.some((ref) => ref.type === normalized.type && ref.value === normalized.value))
        refs.push(normalized);
    }
    const hasHeaderId = refs.length > 0;
    const citationYears = /* @__PURE__ */ new Map();
    for (const match of front.matchAll(
      /(?:\bdoi\s*:\s*|https?:\/\/(?:dx\.)?doi\.org\/)(10\.\d{4,9}\/[a-z0-9._;():/+%~-]+)/giu
    )) {
      const ref = reference("doi", match[1]);
      if (!ref) continue;
      const nearby2 = front.slice(Math.max(0, match.index - 500), match.index);
      citationYears.set(ref.value, new Set(nearby2.match(/\b(?:19|20)\d{2}\b/gu) ?? []));
      if (!refs.some((item) => item.type === "doi" && item.value === ref.value)) refs.push(ref);
    }
    const lead = lines.slice(0, 6);
    const titles = lead.flatMap((line, i2) => [
      titleKey(line),
      ...[2, 3, 4].filter((length) => i2 + length <= lead.length).map((length) => titleKey(lead.slice(i2, i2 + length).join(" ")))
    ]);
    const candidates = new Map(refs.flatMap((ref) => this.find(ref).map((item) => [item.id, item])));
    const matches = [...candidates.values()].filter((item) => {
      const expected = titleKey(item.bib.title);
      const author2 = surname(item.bib.authors[0] ?? "");
      const authorOkay = author2 && titleKey(identity.author + " " + lines.slice(0, 10).join(" ")).split(" ").includes(author2);
      const doi = item.bib.identifiers.find((ref) => ref.type === "doi")?.value;
      const yearOkay = item.bib.year && (lines.slice(0, 14).join(" ").includes(item.bib.year) || doi && citationYears.get(doi)?.has(item.bib.year));
      const declared = titleKey(identity.title);
      const articleCode = identity.title.trim().match(/^([a-z]+\.\d{4,})(?:\s+\d+\.\.\d+)?$/iu)?.[1].toLowerCase();
      const matchingCode = articleCode && doi?.endsWith("." + articleCode);
      const metadataAgrees = !declared || matchingCode || /^(?:untitled|unknown|document)$/u.test(declared) || declared === expected || titles.includes(declared);
      return metadataAgrees && (titles.includes(expected) || declared === expected) && authorOkay && yearOkay && refs.every((ref) => {
        const identified = strong(item.bib).filter((other) => other.type === ref.type);
        return !identified.length || identified.some((other) => other.value === ref.value);
      });
    });
    this.store.run("DELETE FROM file_links WHERE hash=? AND method='identity'", hash2);
    if (matches.length === 1 && new Set(refs.map((ref) => ref.type)).size === refs.length) {
      this.attach(matches[0].id, hash2, 1, count, "identity");
      this.store.run("UPDATE blobs SET status='identified' WHERE hash=?", hash2);
      return;
    }
    if (candidates.size || refs.length && new Set(refs.map((ref) => ref.type)).size !== refs.length) {
      this.store.run("UPDATE blobs SET status='ambiguous' WHERE hash=?", hash2);
      return;
    }
    const yearAt = lines.findIndex((line) => /^(?:19|20)\d{2}$/u.test(line));
    const authorAt = yearAt >= 2 && yearAt <= 6 ? yearAt - 1 : 1;
    const title = identity.title || lines.slice(0, authorAt).join(" ");
    const headerAuthor = identity.author || lines[authorAt];
    if (generate && hasHeaderId && refs.some((ref) => ref.type === "doi" || ref.type === "pmid") && title?.length >= 6 && !/^(?:doi|pmid|abstract|references)\b/iu.test(title) && headerAuthor && /^[\p{L}][\p{L}\s,.'-]{2,100}$/u.test(headerAuthor) && identity.year) {
      const year = identity.year;
      const journalLine = lines.find((line) => /,\s*volume\s+\w+,\s*pages\s+\w+/iu.test(line));
      const journal = journalLine?.match(/^(.*?),\s*volume\s+([^\s,]+),\s*pages\s+(.+)$/iu);
      const version = this.put(
        {
          bib: {
            title,
            authors: [headerAuthor],
            year,
            kind: "article",
            identifiers: refs,
            journal: journal?.[1],
            volume: journal?.[2],
            pages: journal?.[3]
          },
          edition: "unknown",
          events: [],
          key: versionSignature(
            { title, year, authors: [headerAuthor], kind: "article", identifiers: refs },
            "unknown"
          )
        },
        "pdf"
      );
      if (this.activeLinks(version.id).length === 0) this.attach(version.id, hash2, 1, count, "identity");
      this.store.run("UPDATE blobs SET status='identified' WHERE hash=?", hash2);
      return;
    }
    this.store.run("UPDATE blobs SET status='unidentified' WHERE hash=?", hash2);
  }
  search(query, offset, size2) {
    const words = compact(query).toLowerCase().split(" ").filter(Boolean).slice(0, 12);
    if (!words.length) return [];
    return this.store.all("SELECT * FROM versions WHERE " + words.map(() => "instr(lower(bib),?)>0").join(" AND ") + " ORDER BY created DESC,id LIMIT ? OFFSET ?", ...words, size2, offset).map((row) => this.decode(row));
  }
};

// src/providers/exchange.ts
var WARNING_LIMIT = 40;
function warningSink() {
  const seen = /* @__PURE__ */ new Set();
  const list2 = [];
  let dropped = 0;
  return {
    warn(message) {
      if (seen.has(message)) return;
      if (list2.length >= WARNING_LIMIT) {
        dropped += 1;
        return;
      }
      seen.add(message);
      list2.push(message);
    },
    result() {
      if (dropped > 0) list2.push("additional warnings omitted: " + String(dropped));
      return list2;
    }
  };
}
function sanitize(value) {
  return clean(value).replace(/\s+/gu, " ").trim();
}
function slug(value) {
  return value.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
}
function newBib() {
  return { title: "", kind: "article", authors: [], identifiers: [] };
}
function pushRef(identifiers, ref) {
  if (!ref || identifiers.length >= 40) return false;
  if (!identifiers.some((item) => item.type === ref.type && item.value === ref.value)) identifiers.push(ref);
  return true;
}
function scanIdentifiers(text2, identifiers) {
  let found = 0;
  const patterns = [
    [/PMID\s*:?\s*(\d{1,10})/giu, "pmid", (match) => match[1]],
    [/PMC\d{1,10}/giu, "pmcid", (match) => match[0]],
    [/10\.\d{4,9}\/[^\s]+/gu, "doi", (match) => match[0]],
    [/ISBN\s*:?\s*([\dXx-]{9,18})/giu, "isbn", (match) => match[1]]
  ];
  for (const [pattern, type, pick] of patterns) {
    for (const match of text2.matchAll(pattern)) {
      if (pushRef(identifiers, reference(type, pick(match)))) found += 1;
    }
  }
  return found;
}
var BIB_CAPS = [
  ["title", 2e3],
  ["year", 20],
  ["journal", 500],
  ["journalAbbreviation", 500],
  ["language", 40],
  ["volume", 60],
  ["issue", 60],
  ["pages", 100],
  ["articleNumber", 100],
  ["publisher", 500],
  ["issn", 60],
  ["url", 1500],
  ["abstract", 5e4]
];
function capBib(bib, note) {
  const copy = { ...bib };
  for (const [field2, max2] of BIB_CAPS) {
    const value = copy[field2];
    if (typeof value === "string" && value.length > max2) {
      copy[field2] = void 0;
      note(`field ${field2} exceeds the schema limit and was omitted`);
    }
  }
  const authors2 = bib.authors.filter((name) => name.length <= 500).slice(0, 300);
  if (authors2.length !== bib.authors.length) note("author names were limited or omitted");
  copy.authors = authors2;
  return copy;
}
var RIS_KIND = {
  JOUR: "article",
  JOURN: "article",
  BOOK: "book",
  CHAP: "book",
  STD: "standard",
  STAND: "standard",
  PAT: "patent",
  PATENT: "patent",
  THES: "thesis",
  THESIS: "thesis",
  RPRT: "report",
  REPORT: "report",
  WEB: "web",
  WEBPAGE: "web",
  GENERIC: "other",
  UNKNOWN: "other"
};
var RIS_AUTHORS = /* @__PURE__ */ new Set(["AU", "A1"]);
var RIS_ATTACHMENTS = /* @__PURE__ */ new Set(["L1", "L2", "L3", "L4", "L5"]);
var RIS_HANDLED = /* @__PURE__ */ new Set([
  "TY",
  "T1",
  "TI",
  "PY",
  "Y1",
  "DA",
  "JO",
  "JF",
  "VL",
  "IS",
  "SP",
  "EP",
  "DO",
  "SN",
  "PB",
  "LA",
  "UR",
  "AB",
  "N1",
  "N2",
  "NO",
  "KW",
  ...RIS_AUTHORS,
  ...RIS_ATTACHMENTS
]);
var RIS_KNOWN = /* @__PURE__ */ new Set([
  ...RIS_HANDLED,
  "ER",
  "T2",
  "ST",
  "TT",
  "AD",
  "CY",
  "ET",
  "CH",
  "AN",
  "M3",
  "SE",
  "LB",
  "DB",
  "C1",
  "C2",
  "C3",
  "C4",
  "C5",
  "C6",
  "AV",
  "NV",
  "ID",
  "E1",
  "E2",
  "E3",
  "E4",
  "E5"
]);
function parseRis(text2, warn) {
  const records = [];
  let fields = /* @__PURE__ */ new Map();
  let lastTag = "";
  let seen = 0;
  const flush = (truncated) => {
    if (fields.size) {
      seen += 1;
      const record = risRecord(fields, seen, warn);
      if (record) records.push(record);
      fields = /* @__PURE__ */ new Map();
      if (truncated) warn("ris: file ended inside a record");
    }
    lastTag = "";
  };
  for (const line of text2.split(/\r\n|\r|\n/)) {
    if (!line.trim()) continue;
    const strict = line.match(/^([A-Z][A-Z0-9])  - ?(.*)$/);
    const loose = line.match(/^([A-Z][A-Z0-9]) - (.*)$/);
    const match = strict ?? (loose && RIS_KNOWN.has(loose[1]) ? loose : null);
    if (match) {
      const tag = match[1];
      if (tag === "ER") {
        flush(false);
        continue;
      }
      lastTag = tag;
      const values = fields.get(tag) ?? [];
      values.push(sanitize(match[2]));
      fields.set(tag, values);
    } else if (lastTag && fields.has(lastTag)) {
      fields.get(lastTag).push(sanitize(line));
    } else {
      warn("ris: line outside any field was ignored");
    }
  }
  flush(true);
  return records;
}
function risRecord(fields, no, warn) {
  const note = (message) => warn(`ris: record ${no}: ${message}`);
  const joined = (tag) => (fields.get(tag) ?? []).join(" ").trim();
  const bib = newBib();
  const primary = joined("T1");
  const secondary = joined("TI");
  if (primary && secondary && primary !== secondary)
    note("primary and secondary titles differ, primary was used");
  const title = primary || secondary;
  if (!title) {
    note("record without a title was skipped");
    return null;
  }
  if (title.length > 2e3) {
    note("title exceeds the schema limit, record was skipped");
    return null;
  }
  bib.title = title;
  for (const [tag, values] of fields) {
    if (!RIS_AUTHORS.has(tag)) continue;
    for (const value of values) {
      if (!value) continue;
      if (bib.authors.length < 300) bib.authors.push(value);
      else {
        note("author limit reached, extra authors ignored");
        break;
      }
    }
  }
  const type = joined("TY").toUpperCase();
  if (type) {
    const kind = RIS_KIND[type];
    if (kind) bib.kind = kind;
    else {
      bib.kind = "other";
      note("unrecognized reference type, treated as other");
    }
  }
  const py = joined("PY");
  const date2 = joined("Y1") || joined("DA");
  const year = py.match(/^\d{4}/u)?.[0] ?? date2.match(/\b(\d{4})\b/u)?.[1] ?? "";
  if (year) bib.year = year;
  else if (date2) note("year could not be read from the date field");
  const textFields = [
    ["JO", "journal"],
    ["JF", "journalAbbreviation"],
    ["VL", "volume"],
    ["IS", "issue"],
    ["SN", "issn"],
    ["PB", "publisher"],
    ["LA", "language"],
    ["UR", "url"]
  ];
  for (const [tag, field2] of textFields) {
    const value = joined(tag);
    if (value) bib[field2] = value;
  }
  const abstract = [joined("AB"), joined("N2")].filter(Boolean).join(" ");
  if (abstract) bib.abstract = abstract;
  const pages = joined("SP");
  const end = joined("EP");
  if (pages && end && /^\d{1,9}$/u.test(pages)) bib.pages = pages + "-" + end;
  else if (pages) bib.pages = pages;
  else if (end) note("end page ignored without a start page");
  if (joined("DO") && !pushRef(bib.identifiers, reference("doi", joined("DO")))) note("doi ignored");
  const notes = [joined("N1"), joined("NO")].filter(Boolean).join(" ");
  if (notes && scanIdentifiers(notes, bib.identifiers) === 0)
    note("note text is not representable and was skipped");
  if (fields.has("KW")) note("keywords are not representable and were ignored");
  for (const tag of fields.keys()) {
    if (RIS_ATTACHMENTS.has(tag)) note("attachment tags were ignored");
    else if (!RIS_HANDLED.has(tag)) note(`tag ${tag} is not representable and was ignored`);
  }
  return { bib: capBib(bib, note), edition: "unknown", events: [] };
}
var BIB_KIND = {
  article: "article",
  book: "book",
  inbook: "book",
  incollection: "book",
  standard: "standard",
  patent: "patent",
  phdthesis: "thesis",
  mastersthesis: "thesis",
  thesis: "thesis",
  techreport: "report",
  report: "report",
  web: "web",
  online: "web",
  misc: "other"
};
var BIB_TEXT_FIELDS = [
  ["year", "year"],
  ["journal", "journal"],
  ["journaltitle", "journal"],
  ["shortjournal", "journalAbbreviation"],
  ["journalabbreviation", "journalAbbreviation"],
  ["volume", "volume"],
  ["number", "issue"],
  ["pages", "pages"],
  ["articlenumber", "articleNumber"],
  ["issn", "issn"],
  ["publisher", "publisher"],
  ["language", "language"],
  ["abstract", "abstract"],
  ["url", "url"]
];
var BIB_ID_FIELDS = [
  ["doi", "doi"],
  ["pmid", "pmid"],
  ["pmcid", "pmcid"],
  ["isbn", "isbn"]
];
var BIB_ACCEPTED = /* @__PURE__ */ new Set([
  "title",
  "author",
  "note",
  ...BIB_TEXT_FIELDS.map((entry) => entry[0]),
  ...BIB_ID_FIELDS.map((entry) => entry[0])
]);
function scanGroup(text2, start) {
  const parenEntry = text2[start] === "(";
  let depth = 0;
  let inQuote = false;
  for (let index = start; index < text2.length; index += 1) {
    const ch = text2[index];
    if (ch === "\\") {
      index += 1;
      continue;
    }
    if (!parenEntry) {
      if (ch === "{") depth += 1;
      else if (ch === "}") {
        depth -= 1;
        if (depth === 0) return index + 1;
      }
      continue;
    }
    if (ch === '"' && depth === 0) {
      inQuote = !inQuote;
      continue;
    }
    if (inQuote) continue;
    if (ch === "{") depth += 1;
    else if (ch === "}") depth = Math.max(0, depth - 1);
    else if (ch === ")" && depth === 0) return index + 1;
  }
  return -1;
}
function unescapeValue(value) {
  return value.replace(/\\([{}"\\])/gu, "$1");
}
function splitAuthorList(value) {
  const parts = [];
  const lower = value.toLowerCase();
  const isSpace = (ch) => ch !== void 0 && /\s/u.test(ch);
  let depth = 0;
  let start = 0;
  for (let index = 0; index + 3 <= value.length; index += 1) {
    const ch = value[index];
    if (ch === "{") depth += 1;
    else if (ch === "}") depth = Math.max(0, depth - 1);
    else if (depth === 0 && lower.startsWith("and", index) && isSpace(value[index - 1]) && isSpace(value[index + 3])) {
      parts.push(value.slice(start, index));
      start = index + 3;
      index += 2;
    }
  }
  parts.push(value.slice(start));
  return parts.map((part) => sanitize(part).replace(/,+$/u, "")).filter(Boolean);
}
function parseBib(text2, warn) {
  const records = [];
  let seen = 0;
  let position = 0;
  while (position < text2.length) {
    const at = text2.indexOf("@", position);
    if (at === -1) break;
    const header = /^@([a-zA-Z]+)\s*([{(])/u.exec(text2.slice(at));
    if (!header) {
      position = at + 1;
      continue;
    }
    const end = scanGroup(text2, at + header[0].length - 1);
    ensure(end !== -1, "invalid_bibtex", "Check that every BibTeX entry has a closing brace.");
    const body2 = text2.slice(at + header[0].length, end - 1);
    position = end;
    const type = header[1].toLowerCase();
    if (type === "comment" || type === "string" || type === "preamble") {
      if (type === "string") warn("bibtex: macro definitions are not expanded");
      continue;
    }
    seen += 1;
    const note = (message) => warn(`bibtex: record ${seen}: ${message}`);
    const comma = body2.indexOf(",");
    if (comma < 1) {
      note("entry without a citation key was skipped");
      continue;
    }
    const record = bibRecord(parseBibFields(body2.slice(comma + 1), note), type, note);
    if (record) records.push(record);
  }
  return records;
}
function parseBibFields(body2, note) {
  const fields = /* @__PURE__ */ new Map();
  let position = 0;
  while (position < body2.length) {
    const match = /^\s*([a-zA-Z]+)\s*=\s*/u.exec(body2.slice(position));
    if (!match) {
      const comma2 = body2.indexOf(",", position);
      if (comma2 === -1) break;
      position = comma2 + 1;
      note("malformed field was skipped");
      continue;
    }
    const name = match[1].toLowerCase();
    let cursor = position + match[0].length;
    let value = "";
    const opener = body2[cursor];
    if (opener === "{") {
      const end = scanGroup(body2, cursor);
      ensure(end !== -1, "invalid_bibtex", "Check that every BibTeX value has a closing brace.");
      value = unescapeValue(body2.slice(cursor + 1, end - 1));
      cursor = end;
    } else if (opener === '"') {
      let index = cursor + 1;
      while (index < body2.length) {
        if (body2[index] === "\\") {
          index += 2;
          continue;
        }
        if (body2[index] === '"') break;
        index += 1;
      }
      ensure(index < body2.length, "invalid_bibtex", "Check that every quoted BibTeX value is closed.");
      value = unescapeValue(body2.slice(cursor + 1, index));
      cursor = index + 1;
    } else {
      const bare = /^[^,]*/u.exec(body2.slice(cursor))[0];
      value = unescapeValue(bare.trim());
      cursor += bare.length;
    }
    const values = fields.get(name) ?? [];
    values.push(value);
    fields.set(name, values);
    position = cursor;
    const comma = body2.indexOf(",", position);
    if (comma === -1) break;
    position = comma + 1;
  }
  return fields;
}
function bibRecord(fields, type, note) {
  const first = (name) => (fields.get(name) ?? [])[0] ?? "";
  const bib = newBib();
  const title = first("title");
  if (!title) {
    note("entry without a title was skipped");
    return null;
  }
  if (title.length > 2e3) {
    note("title exceeds the schema limit, entry was skipped");
    return null;
  }
  bib.title = title;
  for (const name of splitAuthorList((fields.get("author") ?? []).join(" "))) {
    if (bib.authors.length < 300) bib.authors.push(name);
    else {
      note("author limit reached, extra authors ignored");
      break;
    }
  }
  for (const [name, field2] of BIB_TEXT_FIELDS) {
    const value = first(name);
    if (value && !bib[field2]) bib[field2] = value;
  }
  for (const [name, idType] of BIB_ID_FIELDS) {
    const value = first(name);
    if (value && !pushRef(bib.identifiers, reference(idType, value)))
      note(`${name} ignored as an identifier`);
  }
  const notes = first("note");
  if (notes && scanIdentifiers(notes, bib.identifiers) === 0)
    note("note text is not representable and was skipped");
  const kind = BIB_KIND[type];
  if (kind) bib.kind = kind;
  else {
    bib.kind = "other";
    note("entry type is not representable, treated as other");
  }
  for (const [name, values] of fields) {
    if (values.length > 1) note(`duplicate field ${name} ignored`);
    if (!BIB_ACCEPTED.has(name)) note(`field ${name} is not representable and was ignored`);
  }
  return { bib: capBib(bib, note), edition: "unknown", events: [] };
}
var XML_KIND = {
  "journal article": "article",
  book: "book",
  "book section": "book",
  "edited book": "book",
  report: "report",
  thesis: "thesis",
  patent: "patent",
  standard: "standard",
  "web page": "web",
  generic: "other"
};
var XML_TYPE_NUMBERS = { "17": "article" };
var XML_TEXT_FIELDS = [
  [["dates", "year"], "year"],
  [["pages"], "pages"],
  [["volume"], "volume"],
  [["number"], "issue"],
  [["abstract"], "abstract"],
  [["lang"], "language"],
  [["publisher"], "publisher"]
];
var XML_KNOWN = /* @__PURE__ */ new Set([
  "rec-number",
  "ref-type",
  "contributors",
  "titles",
  "dates",
  "pub-dates",
  "pages",
  "volume",
  "number",
  "abstract",
  "lang",
  "isbn",
  "url",
  "urls",
  "notes",
  "alt-notes",
  "publisher",
  "electronic-resource-num",
  "electronic-resource-number",
  "electronic-resource-numbers",
  "accession-num",
  "remote-database-provider",
  "remote-database-name"
]);
function child(node, local) {
  return node?.children.find((item) => item.local === local);
}
function findLocal(node, local) {
  if (node.local === local) return node;
  for (const item of node.children) {
    const found = findLocal(item, local);
    if (found) return found;
  }
  return void 0;
}
function parseXml(text2, warn) {
  const root = xml(text2);
  const recordsNode = findLocal(root, "records");
  ensure(recordsNode, "invalid_exchange_xml", "Check that the file contains an EndNote records section.");
  const nodes = recordsNode.children.filter((node) => node.local === "record");
  if (!nodes.length) {
    warn("xml: no records were found");
    return [];
  }
  const records = [];
  nodes.forEach((node, index) => {
    const record = xmlRecord(node, text2, index + 1, warn);
    if (record) records.push(record);
  });
  return records;
}
function xmlRecord(node, source2, no, warn) {
  const note = (message) => warn(`xml: record ${no}: ${message}`);
  const read = (item) => item ? sanitize(textOf(item, source2)) : "";
  const bib = newBib();
  const contributors = child(node, "contributors");
  const authorBox = child(contributors, "authors") ?? contributors;
  for (const author2 of (authorBox?.children ?? []).filter((item) => item.local === "author")) {
    const name = read(author2);
    if (!name) continue;
    if (bib.authors.length < 300) bib.authors.push(name);
    else {
      note("author limit reached, extra authors ignored");
      break;
    }
  }
  if (child(contributors, "editors")) note("editors are not representable and were ignored");
  const refType = child(node, "ref-type");
  const typeName = refType ? attr(refType, "name") ?? "" : "";
  const kind = XML_KIND[typeName.toLowerCase()] ?? (refType ? XML_TYPE_NUMBERS[textOf(refType, source2).trim()] : void 0);
  if (kind) bib.kind = kind;
  else if (refType) {
    bib.kind = "other";
    note("reference type is not representable, treated as other");
  }
  const titles = child(node, "titles");
  const title = read(child(titles, "title")) || read(child(titles, "primary-title"));
  if (!title) {
    note("record without a title was skipped");
    return null;
  }
  if (title.length > 2e3) {
    note("title exceeds the schema limit, record was skipped");
    return null;
  }
  bib.title = title;
  const journal = read(child(titles, "secondary-title"));
  if (journal) bib.journal = journal;
  for (const [path, field2] of XML_TEXT_FIELDS) {
    const value = read(path.reduce((current, local) => child(current, local), node));
    if (value && !bib[field2]) bib[field2] = value;
  }
  const urlValue = read(findLocal(node, "url"));
  if (urlValue) bib.url = urlValue;
  const isbn = read(child(node, "isbn"));
  if (isbn && !pushRef(bib.identifiers, reference("isbn", isbn))) note("isbn ignored");
  for (const element of descendants(node)) {
    const value = read(element);
    if (!value) continue;
    if (element.local === "electronic-resource-num" || element.local === "electronic-resource-number") {
      if (/^10\./u.test(value)) {
        if (!pushRef(bib.identifiers, reference("doi", value))) note("doi ignored");
      } else if (/^PMC\d/iu.test(value)) {
        if (!pushRef(bib.identifiers, reference("pmcid", value))) note("pmcid ignored");
      } else note("electronic resource number is not a doi or pmcid and was ignored");
    } else if (element.local === "pubmed-id" || element.local === "pmid") {
      if (!pushRef(bib.identifiers, reference("pmid", value))) note("pmid ignored");
    }
  }
  const accession = read(child(node, "accession-num"));
  if (accession) {
    const database = (read(child(node, "remote-database-provider")) + " " + read(child(node, "remote-database-name"))).toLowerCase();
    if (/\b(nlm|pubmed)\b/u.test(database) || database.includes("national library of medicine")) {
      if (!pushRef(bib.identifiers, reference("pmid", accession))) note("accession-num is not a valid pmid");
    } else note("accession-num ignored without an NLM or PubMed database name");
  }
  const notes = read(child(node, "notes")) || read(child(node, "alt-notes"));
  if (notes && scanIdentifiers(notes, bib.identifiers) === 0)
    note("note text is not representable and was skipped");
  const unknown = [...new Set(node.children.map((item) => item.local))].filter(
    (local) => !XML_KNOWN.has(local)
  );
  if (unknown.length) note("unsupported XML elements ignored");
  return { bib: capBib(bib, note), edition: "unknown", events: [] };
}
var RIS_TYPE_CODE = {
  article: "JOUR",
  book: "BOOK",
  standard: "STD",
  patent: "PAT",
  thesis: "THES",
  report: "RPRT",
  web: "WEB",
  other: "GENERIC"
};
var BIB_ENTRY_TYPE = {
  article: "article",
  book: "book",
  standard: "standard",
  patent: "patent",
  thesis: "thesis",
  report: "techreport",
  web: "web",
  other: "misc"
};
function escapeBibValue(value) {
  return value.replace(/([\\{}])/gu, "\\$1");
}
function bibKey(bib, index, used) {
  const year = (bib.year ?? "").replace(/\D/gu, "").slice(0, 4);
  const doi = bib.identifiers.find((ref) => ref.type === "doi");
  const first = bib.authors[0] ?? "";
  const base = slug(doi ? doi.value.split("/")[1] ?? "" : first.split(",")[0] || first.split(" ")[0] || "") || "ref";
  let key3 = base + year;
  if (used.has(key3)) {
    let serial = index + 1;
    while (used.has(base + "-" + serial)) serial += 1;
    key3 = base + "-" + serial;
  }
  used.add(key3);
  return key3;
}
function risRecordLines(bib, no, warn) {
  const note = (message) => warn(`ris: record ${no}: ${message}`);
  const lines = ["TY  - " + (RIS_TYPE_CODE[bib.kind] ?? "GENERIC")];
  const add = (tag, value) => {
    const safe = sanitize(value);
    if (safe) lines.push(tag + "  - " + safe);
  };
  add("TI", bib.title);
  for (const author2 of bib.authors) add("AU", author2);
  if (bib.year) add("PY", bib.year);
  if (bib.journal) add("JO", bib.journal);
  if (bib.journalAbbreviation) add("JF", bib.journalAbbreviation);
  if (bib.volume) add("VL", bib.volume);
  if (bib.issue) add("IS", bib.issue);
  const range = (bib.pages ?? "").match(/^(\d{1,9})-(\d{1,9})$/u);
  if (range) {
    add("SP", range[1]);
    add("EP", range[2]);
  } else add("SP", bib.pages ?? "");
  for (const ref of bib.identifiers) {
    if (ref.type === "doi") add("DO", ref.value);
    else if (ref.type === "pmid") add("N1", "PMID: " + ref.value);
    else if (ref.type === "pmcid") add("N1", "PMCID: " + ref.value);
    else if (ref.type === "isbn") add("N1", "ISBN: " + ref.value);
    else note("note identifiers are not representable and were skipped");
  }
  if (bib.issn) add("SN", bib.issn);
  if (bib.publisher) add("PB", bib.publisher);
  if (bib.language) add("LA", bib.language);
  if (bib.abstract) add("AB", bib.abstract);
  if (bib.url) add("UR", bib.url);
  if (bib.articleNumber) note("article number is not representable");
  if (bib.bibliographyOnly) note("bibliography-only flag is not representable");
  lines.push("ER  - ");
  return lines;
}
function bibtexBlock(bib, index, used, warn) {
  const note = (message) => warn(`bibtex: record ${index + 1}: ${message}`);
  const fields = [];
  const add = (name, value) => {
    const safe = sanitize(value);
    if (safe) fields.push("  " + name + " = {" + escapeBibValue(safe) + "}");
  };
  add("title", bib.title);
  add("author", bib.authors.join(" and "));
  if (bib.year) add("year", bib.year);
  if (bib.journal) add("journal", bib.journal);
  if (bib.journalAbbreviation) add("shortjournal", bib.journalAbbreviation);
  if (bib.volume) add("volume", bib.volume);
  if (bib.issue) add("number", bib.issue);
  if (bib.pages) add("pages", bib.pages);
  if (bib.articleNumber) add("articlenumber", bib.articleNumber);
  if (bib.issn) add("issn", bib.issn);
  if (bib.publisher) add("publisher", bib.publisher);
  if (bib.language) add("language", bib.language);
  if (bib.abstract) add("abstract", bib.abstract);
  if (bib.url) add("url", bib.url);
  const find = (type2) => bib.identifiers.find((ref) => ref.type === type2);
  for (const [name, idType] of [
    ["doi", "doi"],
    ["pmid", "pmid"],
    ["pmcid", "pmcid"],
    ["isbn", "isbn"]
  ]) {
    const ref = find(idType);
    if (ref) add(name, ref.value);
    if (bib.identifiers.filter((item) => item.type === idType).length > 1)
      note("multiple identifiers of one type, only the first was written");
  }
  for (const ref of bib.identifiers) {
    if (!["doi", "pmid", "pmcid", "isbn"].includes(ref.type))
      note("note identifiers are not representable and were skipped");
  }
  if (bib.bibliographyOnly) note("bibliography-only flag is not representable");
  const type = BIB_ENTRY_TYPE[bib.kind] ?? "misc";
  return "@" + type + "{" + bibKey(bib, index, used) + ",\n" + fields.join(",\n") + "\n}";
}
function parseExchange(text2, format) {
  ensure(typeof text2 === "string", "invalid_input", "Provide the exchange file as text.");
  ensure(format === "ris" || format === "bib" || format === "xml", "invalid_format", "Use ris, bib or xml.");
  const sink = warningSink();
  const body2 = text2.charCodeAt(0) === 65279 ? text2.slice(1) : text2;
  if (!body2.trim()) {
    sink.warn("empty exchange input");
    return { records: [], warnings: sink.result() };
  }
  const records = format === "ris" ? parseRis(body2, sink.warn) : format === "bib" ? parseBib(body2, sink.warn) : parseXml(body2, sink.warn);
  return { records, warnings: sink.result() };
}
function writeExchange(items, format) {
  ensure(Array.isArray(items), "invalid_input", "Provide a list of bibliography entries.");
  ensure(format === "ris" || format === "bib", "invalid_format", "Use ris or bib.");
  for (const item of items) {
    ensure(
      item !== null && typeof item === "object" && typeof item.title === "string" && item.title.trim() !== "",
      "invalid_bib",
      "Every entry needs a non-empty title."
    );
  }
  const sink = warningSink();
  if (!items.length) sink.warn("no records to export");
  if (format === "ris") {
    const text3 = items.map((item, index) => risRecordLines(item, index + 1, sink.warn).join("\r\n")).join("\r\n") + (items.length ? "\r\n" : "");
    return { text: text3, warnings: sink.result() };
  }
  const used = /* @__PURE__ */ new Set();
  const text2 = items.map((item, index) => bibtexBlock(item, index, used, sink.warn)).join("\n\n") + (items.length ? "\n" : "");
  return { text: text2, warnings: sink.result() };
}

// src/providers/remote.ts
var DAY = 864e5;
var PMC_ARCHIVE = "pmc-oa-opendata.s3.amazonaws.com";
var limits = /* @__PURE__ */ new Map([
  ["eutils.ncbi.nlm.nih.gov", 350],
  ["api.crossref.org", 300],
  ["api.openalex.org", 350],
  ["www.ebi.ac.uk", 350],
  ["europepmc.org", 350],
  ["pmc.ncbi.nlm.nih.gov", 350],
  [PMC_ARCHIVE, 350]
]);
function url(host, path, query = {}) {
  const target = new URL("https://" + host + path);
  for (const [key3, value] of Object.entries(query)) target.searchParams.set(key3, value);
  return target;
}
var field = (node, name) => node?.children.find((item) => item.local === name);
var list = (node, name) => node?.children.filter((item) => item.local === name) ?? [];
var pubmedEvents = {
  RetractionIn: "retracted_by",
  RetractionOf: "retracts",
  RetractedandRepublishedIn: "retracted_and_republished_in",
  RetractedandRepublishedFrom: "republished_from",
  ErratumIn: "corrected_by",
  ErratumFor: "corrects",
  ExpressionOfConcernIn: "expression_of_concern",
  ExpressionOfConcernFor: "expression_of_concern_for",
  UpdateIn: "updated_by",
  UpdateOf: "updates"
};
function pubmedRecords(source2) {
  const root = xml(source2, true);
  const text2 = (node) => textOf(node, source2).replace(/\s+/gu, " ").trim();
  const records = [];
  for (const record of [...descendants(root)].filter((item) => item.local === "PubmedArticle")) {
    const citation = field(record, "MedlineCitation");
    const article = field(citation, "Article");
    const journal = field(article, "Journal");
    const issue = field(journal, "JournalIssue");
    const pubdate = field(issue, "PubDate");
    const title = text2(field(article, "ArticleTitle"));
    const pmid = reference("pmid", text2(field(citation, "PMID")));
    if (!title || !pmid) continue;
    const ids = [pmid];
    for (const entry of list(field(field(record, "PubmedData"), "ArticleIdList"), "ArticleId")) {
      const kind = attr(entry, "IdType");
      const id2 = kind === "doi" ? reference("doi", text2(entry)) : kind === "pmc" ? reference("pmcid", text2(entry)) : null;
      if (id2) ids.push(id2);
    }
    const types = list(field(article, "PublicationTypeList"), "PublicationType").map(text2);
    const events = list(field(citation, "CommentsCorrectionsList"), "CommentsCorrections").flatMap((item) => {
      const kind = pubmedEvents[attr(item, "RefType") ?? ""];
      const related = reference("pmid", text2(field(item, "PMID")));
      return kind && related ? [{ kind, related, detail: text2(field(item, "RefSource")).slice(0, 2e3) }] : [];
    });
    records.push({
      bib: {
        title,
        kind: "article",
        identifiers: ids,
        year: text2(field(pubdate, "Year")) || text2(field(pubdate, "MedlineDate")).match(/\b\d{4}\b/u)?.[0],
        authors: list(field(article, "AuthorList"), "Author").map(
          (au) => text2(field(au, "CollectiveName")) || [text2(field(au, "LastName")), text2(field(au, "Initials")) || text2(field(au, "ForeName"))].filter(Boolean).join(" ")
        ).filter(Boolean),
        language: text2(field(article, "Language")),
        journal: text2(field(journal, "Title")),
        journalAbbreviation: text2(field(journal, "ISOAbbreviation")),
        volume: text2(field(issue, "Volume")),
        issue: text2(field(issue, "Issue")),
        pages: text2(field(field(article, "Pagination"), "MedlinePgn")),
        issn: text2(field(journal, "ISSN")),
        abstract: list(field(article, "Abstract"), "AbstractText").map(text2).join("\n").slice(0, 5e4)
      },
      edition: types.some((type) => /retraction of|published erratum|expression of concern/iu.test(type)) ? "notice" : types.includes("Preprint") ? "preprint" : types.some((type) => /republished/iu.test(type)) ? "republished" : "published",
      events,
      key: pmid.value,
      url: "https://pubmed.ncbi.nlm.nih.gov/" + pmid.value + "/"
    });
  }
  return records;
}
var object = (item) => item && typeof item === "object" && !Array.isArray(item) ? item : {};
var array = (item) => Array.isArray(item) ? item : [];
var str = (item, max2 = 500) => typeof item === "string" ? item.trim().slice(0, max2) : "";
function crossref(item) {
  const row = object(item);
  const doi = reference("doi", str(row.DOI));
  const title = str(array(row.title)[0], 2e3);
  if (!doi || !title) return [];
  const events = array(row["update-to"]).flatMap((item2) => {
    const event = object(item2);
    const related = reference("doi", str(event.DOI ?? event.doi));
    const type2 = str(event.type).toLowerCase();
    const kind = type2.includes("retraction") ? "retracts" : type2.includes("correction") || type2.includes("erratum") ? "corrects" : type2.includes("concern") ? "expression_of_concern_for" : "updates";
    return related ? [{ kind, related, detail: type2 }] : [];
  });
  const relation = object(row.relation);
  const relatedKinds = {
    "is-retracted-by": "retracted_by",
    retracts: "retracts",
    "is-corrected-by": "corrected_by",
    "is-correction-of": "corrects",
    "is-updated-by": "updated_by",
    updates: "updates",
    "is-replaced-by": "updated_by",
    replaces: "updates"
  };
  for (const [relationship, kind] of Object.entries(relatedKinds)) {
    for (const item2 of array(relation[relationship])) {
      const entry = object(item2);
      const related = explicitReference(str(entry.id)) ?? reference("doi", str(entry.id));
      if (related) events.push({ kind, related, detail: relationship });
    }
  }
  const pub = array(array(object(row.published ?? row.issued)["date-parts"])[0]);
  const type = str(row.type);
  return [
    {
      bib: {
        title,
        kind: type === "standard" ? "standard" : type === "book" ? "book" : type === "dissertation" ? "thesis" : type === "report" ? "report" : "article",
        authors: array(row.author).map((item2) => {
          const author2 = object(item2);
          return str(author2.name) || [str(author2.family), str(author2.given)].filter(Boolean).join(", ");
        }).filter(Boolean),
        identifiers: [doi],
        year: Number.isInteger(pub[0]) ? String(pub[0]) : void 0,
        journal: str(array(row["container-title"])[0]),
        journalAbbreviation: str(array(row["short-container-title"])[0]),
        language: str(row.language, 40),
        volume: str(row.volume, 60),
        issue: str(row.issue, 60),
        pages: str(row.page, 100),
        articleNumber: str(row["article-number"], 100),
        publisher: str(row.publisher),
        issn: str(array(row.ISSN)[0], 60)
      },
      edition: type === "posted-content" ? "preprint" : events.some((event) => ["retracts", "corrects"].includes(event.kind)) ? "notice" : "published",
      events,
      key: doi.value,
      url: "https://doi.org/" + doi.value
    }
  ];
}
function openalex(item) {
  const row = object(item);
  const title = str(row.title ?? row.display_name, 2e3);
  const doi = reference("doi", str(row.doi));
  const ids = object(row.ids);
  const pmid = reference("pmid", str(ids.pmid).split("/").at(-1) ?? "");
  const pmcid = reference("pmcid", str(ids.pmcid).split("/").at(-1) ?? "");
  const openId = str(row.id);
  if (!title || !openId) return [];
  const source2 = object(object(row.primary_location).source);
  const biblio = object(row.biblio);
  const pages = [str(biblio.first_page, 40), str(biblio.last_page, 40)].filter(Boolean).join("-");
  const events = row.is_retracted === true ? [
    {
      kind: "retracted_by",
      related: { type: "local", value: "openalex retraction flag " + openId.split("/").at(-1) },
      detail: "Retraction reported by OpenAlex"
    }
  ] : [];
  return [
    {
      bib: {
        title,
        kind: str(row.type) === "book" ? "book" : "article",
        authors: array(row.authorships).map((author2) => str(object(object(author2).author).display_name)).filter(Boolean),
        identifiers: [doi, pmid, pmcid].filter((item2) => !!item2),
        year: Number.isInteger(row.publication_year) ? String(row.publication_year) : void 0,
        journal: str(source2.display_name),
        language: str(row.language, 40),
        volume: str(biblio.volume, 60),
        issue: str(biblio.issue, 60),
        pages
      },
      edition: str(row.type) === "preprint" ? "preprint" : "unknown",
      events,
      key: openId,
      url: openId
    }
  ];
}
var RemoteSources = class {
  constructor(store, transport = fetch) {
    this.store = store;
    this.transport = transport;
  }
  store;
  transport;
  allowed(kind) {
    return this.store.get("policy")[kind];
  }
  async fetchBounded(target, kind, bytes2, accept) {
    let current = target;
    for (let redirect = 0; redirect < 4; redirect++) {
      if (!this.allowed(kind)) return { status: "offline" };
      const interval = limits.get(current.hostname);
      if (current.protocol !== "https:" || !interval || current.username || current.password || current.port)
        return { status: "blocked" };
      const delay = this.store.tx(() => {
        const slot = this.store.one(
          "SELECT next FROM provider_slots WHERE host=?",
          current.hostname
        );
        const time = now();
        const next = Math.max(time, slot?.next ?? time);
        this.store.run(
          "INSERT INTO provider_slots VALUES (?,?) ON CONFLICT(host) DO UPDATE SET next=excluded.next",
          current.hostname,
          next + interval
        );
        return next - time;
      });
      if (delay > 8e3) return { status: "temporary_failure" };
      if (delay) await wait(delay);
      if (!this.allowed(kind)) return { status: "offline" };
      let response;
      try {
        const timeout = kind === "publicFullText" ? 3e4 : 1e4;
        response = await this.transport(current, {
          redirect: "manual",
          headers: { Accept: accept, "User-Agent": "med-ref/" + VERSION },
          signal: AbortSignal.timeout(timeout)
        });
      } catch {
        return { status: "temporary_failure" };
      }
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        const location = response.headers.get("location");
        if (!location) return { status: "invalid_response" };
        current = new URL(location, current);
        if (current.hostname !== target.hostname && !(kind === "publicFullText" && ["europepmc.org", "www.ebi.ac.uk", "pmc.ncbi.nlm.nih.gov"].includes(current.hostname)))
          return { status: "blocked" };
        continue;
      }
      const retry = response.headers.get("retry-after");
      const retryMs = retry ? /^\d+$/u.test(retry) ? Number(retry) * 1e3 : Date.parse(retry) - now() : 0;
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        if (response.status === 404) return { status: "not_found" };
        if (response.status === 401 || response.status === 403 || response.status === 451)
          return { status: "blocked" };
        return { status: "temporary_failure", retryMs };
      }
      if (Number(response.headers.get("content-length")) > bytes2) {
        await response.body.cancel();
        return { status: "invalid_response" };
      }
      const segments = [];
      let size2 = 0;
      const reader = response.body.getReader();
      try {
        for (; ; ) {
          const part = await reader.read();
          if (part.done) break;
          size2 += part.value.length;
          if (size2 > bytes2 || !this.allowed(kind)) {
            await reader.cancel();
            return { status: size2 > bytes2 ? "invalid_response" : "offline" };
          }
          segments.push(part.value);
        }
      } catch {
        return { status: "temporary_failure" };
      }
      return {
        status: "ok",
        data: Buffer.concat(segments),
        contentType: response.headers.get("content-type") ?? ""
      };
    }
    return { status: "blocked" };
  }
  async cached(target, force = false) {
    const clean2 = new URL(target);
    clean2.searchParams.delete("api_key");
    const key3 = sha(clean2.href);
    const row = this.store.one("SELECT * FROM provider_cache WHERE key=?", key3);
    if (!this.allowed("externalMetadata"))
      return { status: "offline", data: "", checked: now(), lastSuccess: row?.last_success ?? void 0 };
    if (!force && row && row.expires > now())
      return {
        status: row.status,
        data: row.data,
        checked: row.retrieved,
        lastSuccess: row.last_success ?? void 0
      };
    let fetched = await this.fetchBounded(
      target,
      "externalMetadata",
      6 * 1024 * 1024,
      "application/json, application/xml, text/xml"
    );
    if (fetched.status === "temporary_failure" && (!fetched.retryMs || fetched.retryMs <= 2e3)) {
      await wait(Math.max(300, fetched.retryMs ?? 0));
      fetched = await this.fetchBounded(
        target,
        "externalMetadata",
        6 * 1024 * 1024,
        "application/json, application/xml, text/xml"
      );
    }
    const time = now();
    const valid = fetched.status === "ok";
    const lastSuccess = valid ? time : row?.last_success ?? null;
    const data = valid ? fetched.data.toString("utf8") : row?.data ?? "";
    this.store.run(
      `INSERT INTO provider_cache VALUES (?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET
      status=excluded.status,data=excluded.data,retrieved=excluded.retrieved,last_success=excluded.last_success,expires=excluded.expires`,
      key3,
      fetched.status,
      data,
      time,
      lastSuccess,
      time + (valid ? DAY : Math.max(3e4, fetched.retryMs ?? 0))
    );
    return { status: fetched.status, data, checked: time, lastSuccess: lastSuccess ?? void 0 };
  }
  async lookup(source2, target, decode, force = false) {
    const value = await this.cached(target, force);
    let status = value.status;
    let records = [];
    if (status === "ok") {
      try {
        records = decode(value.data);
        if (!records.length) status = "not_found";
      } catch {
        status = "invalid_response";
      }
    }
    return { source: source2, status, records, checked: value.checked, lastSuccess: value.lastSuccess };
  }
  entrez(method, query) {
    const apiKey = envPath("MED_REF_PUBMED_KEY");
    return url("eutils.ncbi.nlm.nih.gov", "/entrez/eutils/" + method + ".fcgi", {
      db: "pubmed",
      tool: "med-ref",
      ...query,
      ...apiKey ? { api_key: apiKey } : {}
    });
  }
  async pubmedSearch(query, size2, offset, force = false) {
    const search = await this.cached(
      this.entrez("esearch", {
        term: query,
        retmode: "json",
        retmax: String(size2),
        retstart: String(offset)
      }),
      force
    );
    if (search.status !== "ok")
      return {
        source: "pubmed",
        status: search.status,
        records: [],
        checked: search.checked,
        lastSuccess: search.lastSuccess
      };
    try {
      const ids = array(object(fromJson(search.data).esearchresult).idlist).filter(
        (id2) => /^\d{1,10}$/u.test(String(id2))
      );
      if (ids.length)
        return this.lookup(
          "pubmed",
          this.entrez("efetch", { id: ids.join(","), retmode: "xml" }),
          pubmedRecords,
          force
        );
      return {
        source: "pubmed",
        status: "not_found",
        records: [],
        checked: search.checked,
        lastSuccess: search.lastSuccess
      };
    } catch {
      return { source: "pubmed", status: "invalid_response", records: [], checked: search.checked };
    }
  }
  async resolve(ref, force = false) {
    if (ref.type === "pmid") {
      const pubmed = await this.lookup(
        "pubmed",
        this.entrez("efetch", { id: ref.value, retmode: "xml" }),
        pubmedRecords,
        force
      );
      const doi = pubmed.records[0]?.bib.identifiers.find((item) => item.type === "doi");
      return doi ? [pubmed, await this.crossrefDoi(doi.value, force)] : [pubmed];
    }
    if (ref.type === "doi")
      return Promise.all([
        this.crossrefDoi(ref.value, force),
        this.pubmedSearch(ref.value + "[AID]", 3, 0, force)
      ]);
    if (ref.type === "pmcid") return [await this.pubmedSearch(ref.value + "[PMCID]", 3, 0, force)];
    return [];
  }
  crossrefDoi(doi, force) {
    return this.lookup(
      "crossref",
      url("api.crossref.org", "/works/" + encodeURIComponent(doi)),
      (data) => crossref(fromJson(data).message),
      force
    );
  }
  async search(query, sources, size2, offset) {
    return Promise.all(
      sources.map(async (source2) => {
        if (source2 === "pubmed") return this.pubmedSearch(query, size2, offset);
        if (source2 === "crossref")
          return this.lookup(
            source2,
            url("api.crossref.org", "/works", { query, rows: String(size2), offset: String(offset) }),
            (data) => array(object(fromJson(data).message).items).flatMap(crossref)
          );
        if (source2 === "openalex") {
          const apiKey = envPath("MED_REF_OPENALEX_KEY");
          return this.lookup(
            source2,
            url("api.openalex.org", "/works", {
              search: query,
              "per-page": String(size2),
              page: String(Math.floor(offset / size2) + 1),
              ...apiKey ? { api_key: apiKey } : {}
            }),
            (data) => array(fromJson(data).results).flatMap(openalex)
          );
        }
        return { source: source2, status: "not_found", records: [], checked: now() };
      })
    );
  }
  async archiveCopy(bib, pmcid) {
    const listUrl = url(PMC_ARCHIVE, "/", {
      "list-type": "2",
      prefix: pmcid + ".",
      delimiter: "/",
      "max-keys": "20"
    });
    const listing = await this.fetchBounded(listUrl, "publicFullText", 65536, "application/xml");
    if (listing.status !== "ok") return { status: listing.status };
    try {
      const root = xml(listing.data.toString("utf8")).children[0];
      if (root?.local !== "ListBucketResult") return { status: "invalid_response" };
      const prefixes = list(root, "CommonPrefixes");
      if (!prefixes.length) return { status: "not_found" };
      if (prefixes.length !== 1 || field(root, "IsTruncated")?.text !== "false") return { status: "blocked" };
      const prefix = field(prefixes[0], "Prefix")?.text ?? "";
      const match = /^(PMC\d{1,10})\.(\d{1,10})\/$/u.exec(prefix);
      if (!match || match[1] !== pmcid) return { status: "invalid_response" };
      const key3 = prefix + prefix.slice(0, -1);
      const metadata = await this.fetchBounded(
        url(PMC_ARCHIVE, "/" + key3 + ".json"),
        "publicFullText",
        2 * 1024 * 1024,
        "application/json"
      );
      if (metadata.status !== "ok") return { status: metadata.status };
      const record = object(JSON.parse(metadata.data.toString("utf8")));
      if (record.pmcid !== pmcid || record.version !== Number(match[2]))
        return { status: "invalid_response" };
      for (const ref of bib.identifiers) {
        if (!["doi", "pmid", "pmcid"].includes(ref.type)) continue;
        const observed = record[ref.type];
        if (observed && String(observed).toLowerCase() !== ref.value.toLowerCase())
          return { status: "invalid_response" };
      }
      if (record.is_pmc_openaccess !== true || record.is_retracted !== false || record.is_manuscript !== false) {
        return { status: "blocked" };
      }
      if (!record.pdf_url) return { status: bib.abstract ? "abstract_only" : "not_found" };
      if (str(record.pdf_url).split("?")[0] !== "s3://pmc-oa-opendata/" + key3 + ".pdf") {
        return { status: "invalid_response" };
      }
      const result = await this.fetchBounded(
        url(PMC_ARCHIVE, "/" + key3 + ".pdf"),
        "publicFullText",
        32 * 1024 * 1024,
        "application/pdf"
      );
      if (result.status !== "ok") return { status: result.status };
      if (result.data.subarray(0, 5).toString() !== "%PDF-") return { status: "invalid_response" };
      return { status: "ok", bytes: result.data, source: "pmc-oa" };
    } catch {
      return { status: "invalid_response" };
    }
  }
  async publicCopy(bib) {
    if (!this.allowed("publicFullText")) return { status: "offline" };
    const ref = bib.identifiers.find((item) => item.type === "pmcid") ?? bib.identifiers.find((item) => item.type === "pmid" || item.type === "doi");
    if (!ref) return { status: "not_found" };
    if (ref.type === "pmcid") {
      const pmc = reference("pmcid", ref.value);
      if (!pmc) return { status: "invalid_response" };
      const result = await this.archiveCopy(bib, pmc.value);
      if (result.status !== "not_found" && result.status !== "temporary_failure") return result;
    }
    const query = ref.type === "pmcid" ? "PMCID:" + ref.value : ref.type === "pmid" ? "EXT_ID:" + ref.value + " AND SRC:MED" : 'DOI:"' + ref.value + '"';
    const found = await this.fetchBounded(
      url("www.ebi.ac.uk", "/europepmc/webservices/rest/search", {
        query,
        format: "json",
        resultType: "core",
        pageSize: "5"
      }),
      "publicFullText",
      2 * 1024 * 1024,
      "application/json"
    );
    if (found.status !== "ok") return { status: found.status };
    try {
      const records = array(object(fromJson(found.data.toString("utf8")).resultList).result).map(
        object
      );
      const item = records.find(
        (row) => ref.value.toLowerCase() === str(row[ref.type] ?? (ref.type === "pmid" ? row.id : "")).toLowerCase()
      );
      const pmc = reference("pmcid", str(item?.pmcid));
      if (!item || !pmc || str(item.isOpenAccess) !== "Y")
        return { status: bib.abstract || item?.abstractText ? "abstract_only" : "not_found" };
      const result = await this.fetchBounded(
        url("europepmc.org", "/articles/" + pmc.value + "?pdf=render"),
        "publicFullText",
        32 * 1024 * 1024,
        "application/pdf"
      );
      if (result.status === "ok" && result.data?.subarray(0, 5).toString() === "%PDF-")
        return { status: "ok", bytes: result.data, source: "europepmc" };
      return { status: result.status === "ok" ? "invalid_response" : result.status };
    } catch {
      return { status: "invalid_response" };
    }
  }
};

// src/storage/jobs.ts
var LEASE = 12e3;
var Jobs = class {
  constructor(store) {
    this.store = store;
    this.timer = setInterval(() => this.kick(), 500);
    this.timer.unref();
  }
  store;
  owner = id();
  running = /* @__PURE__ */ new Map();
  handlers = /* @__PURE__ */ new Map();
  timer;
  stopped = false;
  on(kind, handler) {
    this.handlers.set(kind, handler);
  }
  enqueue(kind, target, payload) {
    return this.store.tx(() => {
      const existing = this.store.one(
        "SELECT * FROM jobs WHERE kind=? AND target=? AND state IN ('queued','running','paused')",
        kind,
        target
      );
      if (existing) return existing.id;
      const jobId = id();
      const time = now();
      this.store.run(
        "INSERT INTO jobs VALUES (?,?,?,'queued',NULL,NULL,?,?,0,?,'{}',NULL)",
        jobId,
        kind,
        target,
        time,
        time,
        json(payload)
      );
      return jobId;
    });
  }
  get(jobId) {
    const job = this.store.one("SELECT * FROM jobs WHERE id=?", jobId);
    ensure(job, "unknown_job", "Use a job ID returned by the server.");
    return job;
  }
  status(jobId) {
    const job = this.get(jobId);
    const counts = this.store.all(
      "SELECT state, COUNT(*) AS count FROM job_items WHERE job_id=? GROUP BY state ORDER BY state",
      jobId
    );
    const progress = this.store.one(
      "SELECT coalesce(sum(state<>'pending'),0) processed,coalesce(sum(state='pending'),0) remaining,coalesce(sum(page_count),0) pages FROM job_items WHERE job_id=?",
      jobId
    );
    return {
      job_id: job.id,
      kind: job.kind,
      target_id: job.target,
      state: job.state,
      attempts: job.attempts,
      updated: job.updated,
      summary: fromJson(job.summary),
      files: counts,
      progress,
      error: job.error ? fromJson(job.error) : null,
      next: job.state === "paused" || job.state === "failed" ? "resume_job" : job.state === "complete" && job.kind === "audit" ? "next_check" : "job_status"
    };
  }
  resume(jobId) {
    const job = this.get(jobId);
    if (job.state === "paused" || job.state === "failed") {
      this.store.tx(() => {
        const superseding = this.store.one(
          "SELECT * FROM jobs WHERE kind=? AND target=? AND id<>? AND state IN ('queued','running','paused')",
          job.kind,
          job.target,
          jobId
        );
        ensure(!superseding, "job_superseded", "Use the current job for this input.");
        this.store.run(
          "UPDATE jobs SET state='queued',owner=NULL,lease=NULL,error=NULL,updated=? WHERE id=? AND state IN ('paused','failed')",
          now(),
          jobId
        );
        this.store.run(
          "UPDATE job_items SET state='pending' WHERE job_id=? AND state NOT IN ('ready','skipped','pending')",
          jobId
        );
      });
    }
    this.kick();
    return this.status(jobId);
  }
  stop(jobId, pause) {
    const job = this.get(jobId);
    const changed = this.store.run(
      "UPDATE jobs SET state=?,owner=NULL,lease=NULL,updated=? WHERE id=? AND state IN ('queued','running','paused','failed')",
      pause ? "paused" : "cancelled",
      now(),
      jobId
    );
    if (changed && job.kind === "audit")
      this.store.run(
        "UPDATE audits SET state=?,updated=? WHERE id=? AND state IN ('queued','running','failed','paused')",
        pause ? "paused" : "cancelled",
        now(),
        job.target
      );
    return this.status(jobId);
  }
  kick() {
    if (this.stopped) return;
    for (const [kind, handler] of this.handlers) {
      if (this.running.has(kind)) continue;
      let claimed;
      try {
        const eligible = this.store.one(
          "SELECT id FROM jobs WHERE kind=? AND (state='queued' OR (state='running' AND lease<?)) LIMIT 1",
          kind,
          now()
        );
        if (!eligible) continue;
        claimed = this.store.tx(() => {
          const row = this.store.one(
            "SELECT * FROM jobs WHERE kind=? AND (state='queued' OR (state='running' AND lease<?)) ORDER BY created,id LIMIT 1",
            kind,
            now()
          );
          if (!row) return void 0;
          this.store.run(
            "UPDATE jobs SET state='running',owner=?,lease=?,attempts=attempts+1,updated=? WHERE id=?",
            this.owner,
            now() + LEASE,
            now(),
            row.id
          );
          return row;
        });
      } catch {
        continue;
      }
      if (!claimed) continue;
      const job = claimed;
      const controller = new AbortController();
      const check = () => {
        const current = this.get(job.id);
        ensure(
          !controller.signal.aborted && current.owner === this.owner && current.state === "running" && (current.lease ?? 0) >= now(),
          "job_interrupted",
          "Resume the job from its last checkpoint."
        );
      };
      const heartbeat = setInterval(() => {
        try {
          const changed = this.store.run(
            "UPDATE jobs SET lease=?,updated=? WHERE id=? AND state='running' AND owner=? AND lease>=?",
            now() + LEASE,
            now(),
            job.id,
            this.owner,
            now()
          );
          if (!changed) controller.abort();
        } catch {
        }
      }, 2e3);
      heartbeat.unref();
      const promise = Promise.resolve().then(async () => {
        try {
          const result = await handler(job, {
            check,
            signal: controller.signal,
            update: (summary) => this.store.run(
              "UPDATE jobs SET summary=? WHERE id=? AND owner=? AND state='running'",
              json(summary),
              job.id,
              this.owner
            )
          });
          check();
          this.store.run(
            "UPDATE jobs SET state='complete',summary=?,owner=NULL,lease=NULL,updated=? WHERE id=? AND owner=? AND state='running'",
            json(result),
            now(),
            job.id,
            this.owner
          );
        } catch (error) {
          const issue = failure(error);
          this.store.run(
            "UPDATE jobs SET state=?,error=?,owner=NULL,lease=NULL,updated=? WHERE id=? AND owner=? AND state='running'",
            issue.code === "job_interrupted" ? "queued" : "failed",
            json(issue),
            now(),
            job.id,
            this.owner
          );
          if (job.kind === "audit" && issue.code !== "job_interrupted") {
            this.store.run(
              "UPDATE audits SET state='failed',reason=?,updated=? WHERE id=? AND state IN ('queued','running')",
              issue.code,
              now(),
              job.target
            );
          }
        } finally {
          clearInterval(heartbeat);
          this.running.delete(kind);
        }
      }).catch(() => {
      });
      this.running.set(kind, { controller, promise });
    }
  }
  async wait(jobId, signal) {
    for (; ; ) {
      const job = this.get(jobId);
      if (job.state !== "queued" && job.state !== "running") return job;
      ensure(!signal?.aborted, "job_interrupted", "Resume the job from its last checkpoint.");
      this.kick();
      await wait(50);
    }
  }
  async close() {
    this.stopped = true;
    clearInterval(this.timer);
    const tasks = [...this.running.values()];
    for (const { controller } of tasks) controller.abort();
    await Promise.all(tasks.map(({ promise }) => promise));
    this.store.run(
      "UPDATE jobs SET state='queued',owner=NULL,lease=NULL WHERE owner=? AND state='running'",
      this.owner
    );
  }
};

// src/storage/store.ts
import { DatabaseSync, backup } from "node:sqlite";
import { chmodSync, existsSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import { join as join4 } from "node:path";
var SCHEMA_VERSION = 1;
var schema = `
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
  CREATE TABLE grants (
    id TEXT PRIMARY KEY, role TEXT NOT NULL, path TEXT NOT NULL, active INTEGER NOT NULL,
    created INTEGER NOT NULL, UNIQUE(role, path)
  ) STRICT;
  CREATE TABLE roots (
    id TEXT PRIMARY KEY REFERENCES grants(id), recursive INTEGER NOT NULL,
    generation INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'unindexed',
    finished INTEGER
  ) STRICT;
  CREATE TABLE blobs (
    hash TEXT PRIMARY KEY, extractor TEXT NOT NULL, page_count INTEGER NOT NULL,
    status TEXT NOT NULL, identity TEXT NOT NULL, cached INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE paths (
    root_id TEXT NOT NULL REFERENCES roots(id), name TEXT NOT NULL,
    stamp TEXT, hash TEXT REFERENCES blobs(hash), generation INTEGER NOT NULL,
    status TEXT NOT NULL, PRIMARY KEY(root_id, name)
  ) STRICT;
  CREATE INDEX paths_hash ON paths(hash, status);
  CREATE TABLE pages (
    hash TEXT NOT NULL REFERENCES blobs(hash), page INTEGER NOT NULL, label TEXT,
    raw TEXT NOT NULL, normalized TEXT NOT NULL, offsets TEXT NOT NULL, layout TEXT NOT NULL,
    PRIMARY KEY(hash, page)
  ) STRICT;
  CREATE VIRTUAL TABLE page_fts USING fts5(hash UNINDEXED, page UNINDEXED, start UNINDEXED,
    body, tokenize='unicode61');
  CREATE VIRTUAL TABLE page_grams USING fts5(hash UNINDEXED, page UNINDEXED,
    body, tokenize='trigram');
  CREATE TABLE works (id TEXT PRIMARY KEY, created INTEGER NOT NULL) STRICT;
  CREATE TABLE versions (
    id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES works(id),
    edition TEXT NOT NULL, bib TEXT NOT NULL, signature TEXT NOT NULL, created INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX versions_signature ON versions(signature);
  CREATE TABLE identifiers (
    type TEXT NOT NULL, value TEXT NOT NULL, version_id TEXT NOT NULL REFERENCES versions(id),
    PRIMARY KEY(type, value, version_id)
  ) STRICT;
  CREATE TABLE records (
    version_id TEXT NOT NULL REFERENCES versions(id), source TEXT NOT NULL, key TEXT NOT NULL,
    retrieved INTEGER NOT NULL, url TEXT, data TEXT NOT NULL, reason TEXT NOT NULL,
    PRIMARY KEY(version_id, source, key)
  ) STRICT;
  CREATE TABLE events (
    id TEXT PRIMARY KEY, version_id TEXT NOT NULL REFERENCES versions(id),
    kind TEXT NOT NULL, relation TEXT NOT NULL, source TEXT NOT NULL,
    retrieved INTEGER NOT NULL, detail TEXT NOT NULL,
    UNIQUE(version_id, kind, relation, source)
  ) STRICT;
  CREATE TABLE file_links (
    version_id TEXT NOT NULL REFERENCES versions(id), hash TEXT NOT NULL REFERENCES blobs(hash),
    first_page INTEGER NOT NULL, last_page INTEGER NOT NULL, method TEXT NOT NULL, status TEXT NOT NULL,
    PRIMARY KEY(version_id, hash, first_page)
  ) STRICT;
  CREATE INDEX links_hash ON file_links(hash, status);
  CREATE TABLE cache_files (
    hash TEXT PRIMARY KEY REFERENCES blobs(hash), grant_id TEXT REFERENCES grants(id),
    state TEXT NOT NULL, source TEXT NOT NULL
  ) STRICT;
  CREATE TABLE provider_cache (
    key TEXT PRIMARY KEY, status TEXT NOT NULL, data TEXT NOT NULL, retrieved INTEGER NOT NULL,
    last_success INTEGER, expires INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE provider_slots (host TEXT PRIMARY KEY, next INTEGER NOT NULL) STRICT;
  CREATE TABLE searches (
    id TEXT PRIMARY KEY, created INTEGER NOT NULL, query TEXT NOT NULL, sources TEXT NOT NULL,
    results TEXT NOT NULL, note TEXT
  ) STRICT;
  CREATE TABLE projects (
    id TEXT PRIMARY KEY, created INTEGER NOT NULL, grant_id TEXT NOT NULL REFERENCES grants(id),
    current_revision TEXT, current_style TEXT, current_audit TEXT, policy TEXT NOT NULL
  ) STRICT;
  CREATE TABLE revisions (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), created INTEGER NOT NULL,
    grant_id TEXT NOT NULL REFERENCES grants(id), input_hash TEXT NOT NULL, snapshot TEXT NOT NULL
  ) STRICT;
  CREATE INDEX revisions_project ON revisions(project_id, created);
  CREATE TABLE styles (
    id TEXT PRIMARY KEY, created INTEGER NOT NULL, grant_id TEXT REFERENCES grants(id),
    source_hash TEXT, rules TEXT NOT NULL
  ) STRICT;
  CREATE TABLE audits (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
    revision_id TEXT NOT NULL REFERENCES revisions(id), style_id TEXT NOT NULL REFERENCES styles(id),
    previous_id TEXT REFERENCES audits(id), state TEXT NOT NULL, created INTEGER NOT NULL,
    updated INTEGER NOT NULL, reason TEXT, summary TEXT NOT NULL
  ) STRICT;
  CREATE TABLE citations (
    id TEXT PRIMARY KEY, audit_id TEXT NOT NULL REFERENCES audits(id), ordinal INTEGER NOT NULL,
    marker_index INTEGER NOT NULL, claim_index INTEGER NOT NULL, ref_index INTEGER NOT NULL,
    signature TEXT NOT NULL, context TEXT NOT NULL, previous_id TEXT REFERENCES citations(id),
    version_id TEXT REFERENCES versions(id), blob_hash TEXT REFERENCES blobs(hash), facts TEXT NOT NULL
  ) STRICT;
  CREATE INDEX citations_audit ON citations(audit_id, ordinal);
  CREATE TABLE evidence (
    id TEXT PRIMARY KEY, citation_id TEXT NOT NULL REFERENCES citations(id), created INTEGER NOT NULL,
    actor TEXT NOT NULL, assessment TEXT NOT NULL, payload TEXT NOT NULL
  ) STRICT;
  CREATE INDEX evidence_citation ON evidence(citation_id, created);
  CREATE TABLE decisions (
    id TEXT PRIMARY KEY, citation_id TEXT NOT NULL REFERENCES citations(id),
    created INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL,
    carried_from TEXT REFERENCES decisions(id)
  ) STRICT;
  CREATE INDEX decisions_citation ON decisions(citation_id, created);
  CREATE TABLE approvals (
    id TEXT PRIMARY KEY, audit_id TEXT NOT NULL REFERENCES audits(id), created INTEGER NOT NULL,
    actor TEXT NOT NULL, fingerprint TEXT NOT NULL, state TEXT NOT NULL, reason TEXT
  ) STRICT;
  CREATE INDEX approvals_audit ON approvals(audit_id, created);
  CREATE TABLE jobs (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, target TEXT NOT NULL, state TEXT NOT NULL,
    owner TEXT, lease INTEGER, created INTEGER NOT NULL, updated INTEGER NOT NULL,
    attempts INTEGER NOT NULL, payload TEXT NOT NULL, summary TEXT NOT NULL, error TEXT
  ) STRICT;
  CREATE UNIQUE INDEX active_job ON jobs(kind, target) WHERE state IN ('queued','running','paused');
  CREATE TABLE job_items (
    job_id TEXT NOT NULL REFERENCES jobs(id), name TEXT NOT NULL, state TEXT NOT NULL,
    page_count INTEGER NOT NULL DEFAULT 0, extracted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(job_id, name)
  ) STRICT;
  CREATE TABLE exports (
    id TEXT PRIMARY KEY, audit_id TEXT NOT NULL REFERENCES audits(id),
    approval_id TEXT NOT NULL REFERENCES approvals(id), grant_id TEXT NOT NULL REFERENCES grants(id),
    created INTEGER NOT NULL, state TEXT NOT NULL, manifest TEXT NOT NULL, error TEXT
  ) STRICT;
  CREATE TABLE requests (
    method TEXT NOT NULL, id TEXT NOT NULL, fingerprint TEXT NOT NULL,
    owner TEXT NOT NULL, lease INTEGER NOT NULL, result TEXT,
    PRIMARY KEY(method, id)
  ) STRICT;
`;
var localPolicy = { externalMetadata: false, publicFullText: false, modelEvidence: false };
var Store = class _Store {
  constructor(db, home, filename) {
    this.db = db;
    this.home = home;
    this.filename = filename;
  }
  db;
  home;
  filename;
  static async open(home = defaultHome(), create = false) {
    const expected = envPath("MED_REF_LIBRARY_ID");
    const directory = create && !expected ? await privateDir(home) : await canonical(home, "directory").catch(() => null);
    ensure(
      directory || !expected,
      "database_missing",
      "Reconnect the original data directory for the configured library ID."
    );
    ensure(
      directory,
      "setup_required",
      "Select or create the shared library using local setup. Reconnect an existing drive first."
    );
    const pin = join4(directory, "library.id");
    const pinned = existsSync(pin);
    if (pinned) {
      const file = lstatSync(pin);
      ensure(
        file.isFile() && !file.isSymbolicLink() && file.size < 128,
        "invalid_library_pin",
        "Restore the med-ref library identity from the original data directory."
      );
    }
    const filename = join4(directory, "library.sqlite3");
    const existed = existsSync(filename);
    ensure(
      existed || !pinned && !expected,
      "database_missing",
      "Restore library.sqlite3 from a backup in this data directory."
    );
    ensure(existed || create, "setup_required", "Create the shared library in the local setup window.");
    if (existed) {
      const file = lstatSync(filename);
      ensure(
        file.isFile() && !file.isSymbolicLink(),
        "invalid_database_path",
        "Choose a local directory with a regular med-ref database."
      );
      ensure(
        file.size > 0 || !pinned && !expected,
        "database_missing",
        "Restore the empty database from the original library backup."
      );
    }
    const db = new DatabaseSync(filename, { timeout: 5e3, allowExtension: false });
    const store = new _Store(db, directory, filename);
    try {
      db.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;");
      const version = store.one("PRAGMA user_version").user_version;
      ensure(
        version <= SCHEMA_VERSION,
        "newer_database",
        "Use the same or newer med-ref build in both hosts."
      );
      if (pinned || expected) {
        ensure(version !== 0, "database_uninitialized", "Restore the original library database.");
        const existingId = store.get("library_id");
        ensure(
          (!expected || expected === existingId) && (!pinned || readFileSync(pin, "utf8").trim() === existingId),
          "library_id_mismatch",
          "Point both hosts to the same original library."
        );
      }
      if (process.platform !== "win32") chmodSync(filename, 384);
      db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;");
      store.tx(() => {
        const current = store.one("PRAGMA user_version").user_version;
        ensure(
          current <= SCHEMA_VERSION,
          "newer_database",
          "Use the same or newer med-ref build in both hosts."
        );
        if (current === 0) {
          ensure(
            create,
            "database_uninitialized",
            "Finish creating the shared library from the local setup window."
          );
          ensure(
            !store.one("SELECT name FROM sqlite_master WHERE type = 'table'"),
            "unknown_database",
            "Choose a fresh med-ref directory or restore its backup."
          );
          db.exec(schema);
          store.run("INSERT INTO settings VALUES (?,?)", "library_id", json(id()));
          store.run("INSERT INTO settings VALUES (?,?)", "policy", json(localPolicy));
          db.exec("PRAGMA user_version = 1");
        }
      });
      const libraryId = store.get("library_id");
      if (!pinned) {
        try {
          writeFileSync(pin, libraryId + "\n", { flag: "wx", mode: 384 });
        } catch (error) {
          if (error.code !== "EEXIST") throw error;
        }
      }
      ensure(
        readFileSync(pin, "utf8").trim() === libraryId,
        "library_id_mismatch",
        "Restore the library database that matches the selected data directory."
      );
      return store;
    } catch (error) {
      db.close();
      throw error;
    }
  }
  one(sql, ...args) {
    return this.db.prepare(sql).get(...args);
  }
  all(sql, ...args) {
    return this.db.prepare(sql).all(...args);
  }
  run(sql, ...args) {
    return Number(this.db.prepare(sql).run(...args).changes);
  }
  tx(work) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  get(setting) {
    return fromJson(
      this.one("SELECT value FROM settings WHERE key = ?", setting).value
    );
  }
  set(setting, value) {
    this.run(
      "INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      setting,
      json(value)
    );
  }
  grant(grantId, role) {
    const row = this.one("SELECT * FROM grants WHERE id=? AND active=1", grantId);
    ensure(
      row && (!role || row.role === role),
      "grant_required",
      "Select this input or output in the local setup window."
    );
    return row;
  }
  about() {
    return {
      library_id: this.get("library_id"),
      schema_version: SCHEMA_VERSION,
      sqlite: this.one("SELECT sqlite_version() AS version").version,
      journal_mode: this.one("PRAGMA journal_mode").journal_mode,
      fts5: Boolean(this.one("SELECT 1 FROM pragma_module_list WHERE name='fts5'"))
    };
  }
  async snapshot() {
    const folder = await privateDir(join4(this.home, "backups"));
    const filename = "library-" + date(now()).replace(/[:.]/g, "-") + "-" + id().slice(0, 8) + ".sqlite3";
    const target = join4(folder, filename);
    await backup(this.db, target);
    if (process.platform !== "win32") chmodSync(target, 384);
    return filename;
  }
  close() {
    this.db.close();
  }
};

// src/verification/style.ts
var disposition = external_exports.enum(["list", "inline", "hold"]);
var labRulesSchema = external_exports.strictObject({
  name: external_exports.string().trim().min(1).max(120),
  abstractOnly: external_exports.enum(["hold", "allow_exception"]).optional(),
  requireFullText: external_exports.boolean().default(false),
  requirePublicationCheck: external_exports.boolean().default(false),
  allowRetractionException: external_exports.boolean().default(true)
});
var rulesSchema = external_exports.object({
  journal: external_exports.string().trim().min(1).max(200),
  issn: external_exports.string().max(25).optional(),
  manuscriptType: external_exports.string().trim().min(1).max(100).default("article"),
  citation: external_exports.enum(["brackets", "superscript", "author_year"]).default("brackets"),
  separator: external_exports.enum([",", ", ", "; ", "/"]).default(","),
  compressRanges: external_exports.boolean().default(false),
  order: external_exports.enum(["document", "body_then_captions"]).default("document"),
  maxAuthors: external_exports.number().int().min(1).max(100).default(6),
  abbreviatedJournal: external_exports.boolean().default(true),
  doiFinalPeriod: external_exports.boolean().default(false),
  expandPageRange: external_exports.boolean().default(false),
  nonEnglish: disposition.default("inline"),
  book: disposition.default("inline"),
  web: disposition.default("inline"),
  standard: disposition.default("list"),
  patent: disposition.default("list"),
  abstractOnly: external_exports.enum(["hold", "allow_exception"]).default("hold"),
  lab: external_exports.object({ sourceHash: external_exports.string(), grantId: external_exports.string(), policy: labRulesSchema }).optional(),
  ruleEvidence: external_exports.array(external_exports.object({ page: external_exports.number().int().positive().optional(), description: external_exports.string().max(250) })).max(30).default([])
});
var oralScience = rulesSchema.parse({
  journal: "Journal of Oral Science",
  issn: "1880-4926",
  citation: "brackets",
  maxAuthors: 6,
  doiFinalPeriod: false,
  nonEnglish: "inline",
  book: "inline",
  web: "inline",
  patent: "list",
  standard: "list",
  ruleEvidence: [{ description: "Journal of Oral Science instructions, June 2026 fixed example" }]
});
var standardStyle = rulesSchema.parse({
  journal: "Numbered references",
  nonEnglish: "list",
  book: "list",
  web: "list"
});
function dispositionFor(bib, rules) {
  if (bib.kind === "standard") return rules.standard;
  if (bib.kind === "patent") return rules.patent;
  if (bib.kind === "book") return rules.book;
  if (bib.kind === "web") return rules.web;
  const english = bib.language ? /^(?:en|eng|english)(?:-|$)/iu.test(bib.language) : !/[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(bib.title);
  return bib.kind === "article" && !english ? rules.nonEnglish : "list";
}
function author(name) {
  const [family, given, ...rest] = name.split(",").map((value) => value.trim());
  if (!given) return compact(name);
  const initials = given.split(/[\s.-]+/u).filter(Boolean).map((part) => part[0]?.toUpperCase()).join("");
  return [family, initials, ...rest].filter(Boolean).join(" ");
}
function pageRange(value, rules) {
  if (!rules.expandPageRange) return value;
  return value.replace(/\b(\d{2,})[-\u2013](\d+)\b/gu, (raw, start, end) => {
    return end.length < start.length ? start + "-" + start.slice(0, -end.length) + end : raw;
  });
}
function bibliographyEntry(bib, rules, number) {
  const people = bib.authors.slice(0, rules.maxAuthors).map(author).join(", ") + (bib.authors.length > rules.maxAuthors ? ", et al." : "");
  const chunks = [];
  if (people) chunks.push(people.replace(/\.$/u, "") + ".");
  chunks.push(bib.title.replace(/[.!?]$/u, "") + ".");
  const journal = (rules.abbreviatedJournal ? bib.journalAbbreviation || bib.journal : bib.journal) || bib.publisher || "";
  const location = [
    bib.year,
    bib.volume ? (bib.year ? ";" : "") + bib.volume : "",
    bib.issue ? "(" + bib.issue + ")" : "",
    bib.pages || bib.articleNumber ? (bib.volume || bib.year ? ":" : "") + pageRange(bib.pages || bib.articleNumber || "", rules) : ""
  ].join("");
  if (journal || location)
    chunks.push([journal, location].filter(Boolean).join(" ").replace(/\.$/u, "") + ".");
  const doi = bib.identifiers.find((ref) => ref.type === "doi")?.value;
  if (doi) chunks.push("https://doi.org/" + doi + (rules.doiFinalPeriod ? "." : ""));
  if (!doi && bib.url && /^https:\/\/\S+$/u.test(bib.url)) chunks.push(bib.url);
  return clean((number === void 0 ? "" : "[" + number + "] ") + chunks.join(" "));
}
function authorYear(bib) {
  const family = (authorName) => authorName.includes(",") ? authorName.split(",")[0].trim() : authorName.replace(/\s+[A-Z]{1,4}$/u, "").trim();
  const names = bib.authors.map(family).filter(Boolean);
  const lead = names.length > 2 ? names[0] + " et al." : names.join(" & ") || bib.publisher || bib.title;
  return clean(lead + " " + (bib.year || "n.d."));
}
var superscripts = "\u2070\xB9\xB2\xB3\u2074\u2075\u2076\u2077\u2078\u2079";
function numericLabel(numbers, rules) {
  const unique = [...new Set(numbers)];
  const output = [];
  for (let i2 = 0; i2 < unique.length; i2++) {
    let end = i2;
    if (rules.compressRanges) while (unique[end + 1] === unique[end] + 1) end++;
    if (end - i2 >= 2) {
      output.push(unique[i2] + "\u2013" + unique[end]);
      i2 = end;
    } else output.push(String(unique[i2]));
  }
  const joined = output.join(rules.separator);
  return rules.citation === "superscript" ? joined.replace(/\d/gu, (char) => superscripts[Number(char)]) : "[" + joined + "]";
}
var alphabetical = (a, b) => key(authorYear(a)).localeCompare(key(authorYear(b))) || key(a.title).localeCompare(key(b.title));

// src/verification/audit.ts
var statuses = ["supports", "partial", "contradicts", "not_found", "uncertain"];
var semanticIssues = [
  "causal_overstatement",
  "population_mismatch",
  "number_mismatch",
  "comparison_mismatch",
  "timing_mismatch",
  "scope_mismatch",
  "other"
];
var assessmentSchema = external_exports.object({
  status: external_exports.enum(statuses),
  reason: external_exports.string().trim().min(1).max(1500),
  issue: external_exports.enum(semanticIssues).optional(),
  evidence: external_exports.array(
    external_exports.object({
      page: external_exports.number().int().min(1).max(2e4),
      start: external_exports.number().int().nonnegative().optional(),
      quote: external_exports.string().min(1).max(1200),
      section: external_exports.enum(["abstract", "methods", "results", "discussion", "table_figure", "other"]).default("other")
    })
  ).max(6).default([])
});
var publicationBlocks = (events) => events.some((kind) => ["retracted_by", "retracted_and_republished_in"].includes(kind)) ? "retracted_version" : events.some((kind) => kind === "expression_of_concern") ? "publication_concern" : null;
var parseFacts = (row) => fromJson(row.facts);
var publicString = (value) => clean(value).replace(/\bfile:\/{1,3}[^\s"'<>]+/giu, "[local value]").replace(/\b(?:sk-|ghp_|gho_|xox[baprs]-)[a-z0-9_-]{12,}/giu, "[local value]").replace(/\bBearer\s+[a-z0-9._~+\/-]{12,}/giu, "[local value]").replace(
  /\b(?:[a-z]:[\\/]|\\\\)[^\s"'<>]+|(?:^|[\s("'=])\/(?:[^\s"'<>/]+\/)+[^\s"'<>]+/giu,
  " [local value]"
).replace(/\b(?:api[_-]?key|token|password|authorization)\s*[:=]\s*\S+/giu, "[local value]");
var Audits = class {
  constructor(store, jobs, catalog2, index, hooks) {
    this.store = store;
    this.jobs = jobs;
    this.catalog = catalog2;
    this.index = index;
    this.hooks = hooks;
    jobs.on("audit", (job, context) => this.run(job, context));
  }
  store;
  jobs;
  catalog;
  index;
  hooks;
  project(projectId) {
    const row = this.store.one("SELECT * FROM projects WHERE id=?", projectId);
    ensure(row, "unknown_project", "Scan a selected manuscript first.");
    return row;
  }
  revision(revisionId) {
    const row = this.store.one("SELECT * FROM revisions WHERE id=?", revisionId);
    ensure(row, "unknown_revision", "Rescan the manuscript.");
    return { row, result: fromJson(row.snapshot) };
  }
  style(styleId2) {
    const row = this.store.one("SELECT * FROM styles WHERE id=?", styleId2);
    ensure(row, "unknown_style", "Prepare a journal style first.");
    return { row, rules: fromJson(row.rules) };
  }
  audit(auditId) {
    const row = this.store.one("SELECT * FROM audits WHERE id=?", auditId);
    ensure(row, "unknown_audit", "Start a manuscript audit first.");
    return row;
  }
  cite(citationId) {
    const row = this.store.one("SELECT * FROM citations WHERE id=?", citationId);
    ensure(row, "unknown_citation", "Use a citation ID from next_check.");
    return row;
  }
  citations(auditId) {
    return this.store.all("SELECT * FROM citations WHERE audit_id=? ORDER BY ordinal", auditId);
  }
  evidence(citationId) {
    const row = this.store.one(
      "SELECT * FROM evidence WHERE citation_id=? ORDER BY created DESC,rowid DESC LIMIT 1",
      citationId
    );
    return row ? { ...row, payload: fromJson(row.payload) } : null;
  }
  decision(citationId) {
    return this.store.one(
      "SELECT * FROM decisions WHERE citation_id=? ORDER BY created DESC,rowid DESC LIMIT 1",
      citationId
    ) ?? null;
  }
  lastReview(project) {
    if (project.current_audit) {
      const audit = this.audit(project.current_audit);
      if (["needs_review", "approved", "exported"].includes(audit.state)) return audit.id;
      if (audit.previous_id) return audit.previous_id;
    }
    return null;
  }
  start(projectId, input2 = {}) {
    const auditId = this.store.tx(() => {
      const project = this.project(projectId);
      const revisionId = input2.revisionId ?? project.current_revision;
      const styleId2 = input2.styleId ?? project.current_style;
      ensure(
        revisionId && styleId2,
        "audit_inputs_required",
        "Scan the manuscript and prepare the style first."
      );
      ensure(
        this.revision(revisionId).row.project_id === projectId && project.current_revision === revisionId,
        "revision_superseded",
        "Start the audit on the current manuscript revision."
      );
      this.style(styleId2);
      if (project.current_audit) {
        const current = this.audit(project.current_audit);
        if (current.revision_id === revisionId && current.style_id === styleId2 && ["queued", "running", "paused"].includes(current.state))
          return current.id;
        this.expire(current.id, "new_audit");
      }
      const auditId2 = id();
      this.store.run(
        "INSERT INTO audits VALUES (?,?,?,?,?,'queued',?,?,NULL,?)",
        auditId2,
        projectId,
        revisionId,
        styleId2,
        this.lastReview(project),
        now(),
        now(),
        json({ external: !!input2.external, publicFullText: !!input2.publicFullText })
      );
      this.store.run(
        "UPDATE projects SET current_audit=?,current_style=? WHERE id=?",
        auditId2,
        styleId2,
        projectId
      );
      return auditId2;
    });
    const jobId = this.jobs.enqueue("audit", auditId, {});
    this.jobs.kick();
    return { audit_id: auditId, job_id: jobId, next: "job_status" };
  }
  async run(job, context) {
    const audit = this.audit(job.target);
    if (audit.state === "needs_review" && this.citations(audit.id).length)
      return { audit_id: audit.id, citations: this.citations(audit.id).length };
    context.check();
    this.store.run("UPDATE audits SET state='running',updated=? WHERE id=?", now(), audit.id);
    const { result } = this.revision(audit.revision_id);
    const { rules } = this.style(audit.style_id);
    const settings = fromJson(audit.summary);
    const roots = this.index.roots().map((root) => this.index.refresh(root.id));
    for (const jobId of roots) await this.jobs.wait(jobId, context.signal);
    context.update({ phase: "resolving", libraries: roots.length });
    const cache = /* @__PURE__ */ new Map();
    const drafts = [];
    for (const [markerIndex, marker] of result.markers.entries()) {
      const refs = marker.references.length ? marker.references : [null];
      for (const [refIndex, ref] of refs.entries()) {
        context.check();
        const refKey = stable(ref);
        if (!cache.has(refKey))
          cache.set(
            refKey,
            ref ? this.hooks.resolve(
              ref,
              !!settings.external,
              !!settings.publicFullText,
              context.signal,
              audit.project_id
            ) : Promise.resolve({ ids: [], lookup: [] })
          );
        const resolved = await cache.get(refKey);
        const versions2 = resolved.ids;
        for (const [claimIndex, claim] of marker.claims.entries()) {
          const selectionKey = this.selectionKey(audit.project_id, marker, claimIndex, refIndex, ref);
          const chosen = this.store.one(
            "SELECT value FROM settings WHERE key=?",
            selectionKey
          );
          const picked = chosen ? versions2.find((version2) => version2.id === fromJson(chosen.value)) : void 0;
          const version = picked ?? (versions2.length === 1 ? versions2[0] : void 0);
          const links = version ? this.catalog.activeLinks(version.id) : [];
          const confirmed = links.filter((link3) => link3.method === "human");
          const link2 = confirmed.length === 1 ? confirmed[0] : links.length === 1 ? links[0] : null;
          const publication = [
            ...new Set(
              (version ? [version] : versions2).flatMap(
                (version2) => this.catalog.events(version2.id).map((event) => event.kind)
              )
            )
          ].sort();
          const relations = sha(
            stable((version ? [version] : versions2).map((item) => this.catalog.relationGraph(item.id)))
          );
          const disposition2 = version ? dispositionFor(version.bib, rules) : "hold";
          const availability = link2 ? "full_text" : links.length ? "ambiguous_pdf" : version?.bib.bibliographyOnly ? "bibliography_only" : this.index.statusIncomplete() ? "index_incomplete" : version?.bib.abstract ? "abstract_only" : "full_text_missing";
          const issue = marker.protected.length ? "protected_location" : !versions2.length ? "reference_unresolved" : publicationBlocks(publication) ?? (!version ? "ambiguous_reference" : null) ?? (disposition2 === "hold" ? "style_holds_material" : null) ?? (["full_text", "bibliography_only"].includes(availability) ? null : availability);
          const signature = sha(
            stable({ claim: key(claim), ref: ref?.type === "local" ? ref.value : version?.id ?? ref })
          );
          const facts = {
            ref,
            link: link2,
            versions: versions2.map((item) => item.id),
            publication,
            disposition: disposition2,
            availability,
            lookup: [...resolved.lookup, ...resolved.availability ? [resolved.availability] : []],
            issue,
            relations,
            recheck: issue ? "held" : "new",
            why: issue ?? "new_claim",
            material: this.material(version, link2, publication, availability, issue, relations)
          };
          drafts.push({
            row: {
              id: id(),
              audit_id: audit.id,
              ordinal: drafts.length + 1,
              marker_index: markerIndex,
              claim_index: claimIndex,
              ref_index: refIndex,
              signature,
              context: sha(key(marker.context)),
              previous_id: null,
              version_id: version?.id ?? null,
              blob_hash: link2?.hash ?? null,
              facts: ""
            },
            facts
          });
        }
      }
      context.update({
        phase: "resolving",
        checked_markers: markerIndex + 1,
        total_markers: result.markers.length
      });
    }
    const prior = audit.previous_id ? this.citations(audit.previous_id) : [];
    const priorDocument = audit.previous_id ? this.revision(this.audit(audit.previous_id).revision_id).result : null;
    this.store.tx(() => {
      context.check();
      ensure(
        this.project(audit.project_id).current_audit === audit.id,
        "audit_superseded",
        "Start a fresh audit on the current inputs."
      );
      for (const { row, facts } of drafts) {
        const matched = prior.filter((item) => item.signature === row.signature);
        const repeated = drafts.filter((item) => item.row.signature === row.signature).length > 1;
        const contextMatches = matched.filter((item) => item.context === row.context);
        const sameContextUnique = drafts.filter((item) => item.row.signature === row.signature && item.row.context === row.context).length === 1;
        const previous = !repeated && matched.length === 1 ? matched[0] : contextMatches.length === 1 && sameContextUnique ? contextMatches[0] : void 0;
        if (previous) {
          row.previous_id = previous.id;
          const old = parseFacts(previous);
          if (old.material === facts.material && old.issue === facts.issue) {
            facts.recheck = facts.issue ? "held" : "retained";
            facts.why = facts.issue ?? "claim_and_evidence_unchanged";
          } else {
            facts.recheck = facts.issue ? "held" : "changed";
            facts.why = old.availability !== facts.availability ? "full_text_availability_changed" : previous.blob_hash !== row.blob_hash ? "pdf_changed" : old.relations !== facts.relations ? "publication_status_changed" : "edition_or_review_requirement_changed";
          }
        } else if (matched.length) {
          facts.recheck = "changed";
          facts.why = "ambiguous_claim_alignment";
        } else if (priorDocument && this.modifiedCandidate(result, row, facts, priorDocument, prior)) {
          facts.recheck = facts.issue ? "held" : "changed";
          facts.why = "claim_or_reference_changed";
        }
        row.facts = json(facts);
        this.store.run(
          "INSERT INTO citations VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
          row.id,
          row.audit_id,
          row.ordinal,
          row.marker_index,
          row.claim_index,
          row.ref_index,
          row.signature,
          row.context,
          row.previous_id,
          row.version_id,
          row.blob_hash,
          row.facts
        );
        if (previous && parseFacts(previous).material === facts.material && facts.why !== "ambiguous_claim_alignment") {
          const evidence = this.evidence(previous.id);
          if (evidence)
            this.store.run(
              "INSERT INTO evidence VALUES (?,?,?,?,?,?)",
              id(),
              row.id,
              now(),
              evidence.actor,
              evidence.assessment,
              json(evidence.payload)
            );
          const decision = this.decision(previous.id);
          if (decision && parseFacts(previous).disposition === facts.disposition)
            this.store.run(
              "INSERT INTO decisions VALUES (?,?,?,?,?,?,?)",
              id(),
              row.id,
              now(),
              decision.actor,
              decision.action,
              decision.reason,
              decision.id
            );
        }
      }
      this.store.run(
        "UPDATE audits SET state='needs_review',updated=?,reason=NULL WHERE id=?",
        now(),
        audit.id
      );
    });
    return {
      audit_id: audit.id,
      citations: drafts.length,
      markers: result.markers.length,
      next: "next_check"
    };
  }
  modifiedCandidate(current, row, facts, prior, oldRows) {
    const marker = current.markers[row.marker_index];
    const claim = key(marker.claims[row.claim_index]);
    return oldRows.some((old) => {
      if (parseFacts(old).ref?.value !== facts.ref?.value && old.marker_index !== row.marker_index)
        return false;
      const priorMarker = prior.markers[old.marker_index];
      if (!priorMarker) return false;
      const oldClaim = key(priorMarker.claims[old.claim_index]);
      if (claim === oldClaim) return true;
      if (old.marker_index !== row.marker_index || !facts.ref || !oldClaim || !claim) return false;
      const [short, long] = claim.length <= oldClaim.length ? [claim, oldClaim] : [oldClaim, claim];
      return old.version_id === row.version_id && Math.abs(current.markers.length - prior.markers.length) === 0 || long.startsWith(short.slice(0, Math.max(8, Math.floor(short.length / 2))));
    });
  }
  material(version, link2, publication, availability, issue, relations) {
    return sha(stable({ version: version?.id, link: link2, publication, availability, issue, relations }));
  }
  selectionKey(projectId, marker, claim, refIndex, ref) {
    return "selection:" + projectId + ":" + sha(stable({ claim: key(marker.claims[claim]), context: key(marker.context), refIndex, ref }));
  }
  selectVersion(citationId, versionId) {
    const row = this.cite(citationId);
    const audit = this.audit(row.audit_id);
    const facts = parseFacts(row);
    ensure(
      facts.versions.includes(versionId),
      "invalid_version_selection",
      "Select a listed candidate edition in the review window."
    );
    const project = this.project(audit.project_id);
    ensure(project.current_audit === audit.id, "audit_superseded", "Open the current audit.");
    const marker = this.revision(audit.revision_id).result.markers[row.marker_index];
    this.store.tx(() => {
      this.store.set(
        this.selectionKey(project.id, marker, row.claim_index, row.ref_index, facts.ref),
        versionId
      );
      this.expire(audit.id, "edition_selection_changed");
    });
  }
  available(row) {
    const stored = parseFacts(row).link;
    ensure(
      stored && row.version_id && this.catalog.activeLinks(row.version_id).some((link2) => stable(link2) === stable(stored)),
      "pdf_not_confirmed",
      "Refresh the indexes and resolve the cited PDF edition."
    );
    return stored;
  }
  assertRecordedIdentity(audit) {
    for (const row of this.citations(audit.id)) {
      const facts = parseFacts(row);
      if (facts.ref && facts.ref.type !== "local") {
        ensure(
          stable(
            this.catalog.find(facts.ref).map((version) => version.id).sort()
          ) === stable([...facts.versions].sort()),
          "reference_identity_changed",
          "Resolve the reference again and run a new audit."
        );
      }
      const versions2 = row.version_id ? [row.version_id] : facts.versions;
      const current = sha(stable(versions2.map((id2) => this.catalog.relationGraph(id2))));
      ensure(
        !facts.relations || current === facts.relations,
        "publication_status_changed",
        "Review the updated publication notices in a new audit."
      );
      const links = row.version_id ? this.catalog.activeLinks(row.version_id) : [];
      const human = links.filter((link2) => link2.method === "human");
      const selected = human.length === 1 ? human[0] : links.length === 1 ? links[0] : null;
      ensure(
        stable(facts.link) === stable(selected),
        "pdf_link_changed",
        "Review the updated PDF selection in a new audit."
      );
    }
  }
  mutable(row) {
    const audit = this.audit(row.audit_id);
    ensure(
      this.project(audit.project_id).current_audit === audit.id && audit.state === "needs_review",
      "audit_not_open_for_review",
      "Open a current audit that is awaiting review."
    );
    return audit;
  }
  modelAllowed() {
    return this.store.get("policy").modelEvidence;
  }
  findEvidence(citationId, query, size2, local = false) {
    const row = this.cite(citationId);
    ensure(
      local || this.modelAllowed(),
      "local_review_required",
      "Open the local review window to inspect evidence."
    );
    const link2 = this.available(row);
    return this.index.find(link2, query, size2).map((hit) => {
      const start = Math.max(0, hit.start - 120);
      const quote = hit.data.raw.slice(start, start + 620);
      const snippet = local ? clean(quote) : publicString(quote);
      return {
        pdf_page: hit.page,
        printed_label: local ? hit.data.label : publicString(hit.data.label ?? ""),
        start,
        snippet,
        redacted: snippet !== quote,
        layout: hit.data.layout,
        blob_hash: link2.hash
      };
    });
  }
  readContext(citationId, page2, start, length, local = false) {
    const row = this.cite(citationId);
    ensure(
      local || this.modelAllowed(),
      "local_review_required",
      "Open the local review window to inspect evidence."
    );
    const link2 = this.available(row);
    const data = this.index.page(link2, page2);
    ensure(start <= data.raw.length, "invalid_text_span", "Use an offset returned by find_evidence.");
    const value = data.raw.slice(start, start + length);
    const displayed = local ? clean(value) : publicString(value);
    return {
      pdf_page: page2,
      printed_label: local ? data.label : publicString(data.label ?? ""),
      start,
      end: start + value.length,
      text: displayed,
      redacted: displayed !== value,
      layout: data.layout,
      blob_hash: link2.hash,
      total_characters: data.raw.length
    };
  }
  checked(row, input2) {
    const quotes = [];
    if (input2.evidence.length) {
      const link2 = this.available(row);
      for (const quote of input2.evidence) {
        const data = this.index.page(link2, quote.page);
        const start = quote.start ?? data.raw.indexOf(quote.quote);
        ensure(
          start >= 0 && data.raw.slice(start, start + quote.quote.length) === quote.quote && (quote.start !== void 0 || data.raw.indexOf(quote.quote, start + 1) < 0),
          "quote_span_mismatch",
          "Use an exact PDF excerpt and its physical page and offset."
        );
        quotes.push({
          page: quote.page,
          start,
          end: start + quote.quote.length,
          quote: quote.quote,
          section: quote.section,
          layout: data.layout,
          hash: link2.hash
        });
      }
    }
    if (["supports", "partial", "contradicts"].includes(input2.status))
      ensure(
        quotes.length,
        "assessment_requires_quote",
        "Attach the exact extract and physical page for this semantic assessment."
      );
    const facts = parseFacts(row);
    return {
      reason: input2.reason,
      issue: input2.issue,
      quotes,
      scope: quotes.length ? quotes.every((quote) => quote.section === "abstract") ? "abstract" : "full_text" : facts.availability
    };
  }
  propose(citationId, input2) {
    ensure(this.modelAllowed(), "local_review_required", "Submit the assessment in the local review window.");
    const row = this.cite(citationId);
    return this.store.tx(() => {
      const audit = this.audit(row.audit_id);
      ensure(
        this.project(audit.project_id).current_audit === audit.id,
        "audit_superseded",
        "Use the current audit."
      );
      ensure(
        ["needs_review", "approved", "exported"].includes(audit.state),
        "audit_not_open_for_review",
        "Use a current reviewable audit."
      );
      this.assertRecordedIdentity(audit);
      const prior = this.evidence(row.id);
      const evidence = this.checked(row, input2);
      if (prior?.assessment === input2.status && stable(prior.payload) === stable(evidence)) {
        return {
          assessment_id: prior.id,
          citation_id: row.id,
          status: input2.status,
          verified_spans: evidence.quotes.length,
          next: "review_report"
        };
      }
      if (["approved", "exported"].includes(audit.state)) this.expire(audit.id, "assessment_replaced");
      if (this.decision(row.id))
        this.store.run(
          "INSERT INTO decisions VALUES (?,?,?,?,?,?,NULL)",
          id(),
          row.id,
          now(),
          "system",
          "hold",
          "Assessment changed after the previous decision."
        );
      const evidenceId = id();
      this.store.run(
        "INSERT INTO evidence VALUES (?,?,?,?,?,?)",
        evidenceId,
        row.id,
        now(),
        "agent",
        input2.status,
        json(evidence)
      );
      return {
        assessment_id: evidenceId,
        citation_id: row.id,
        status: input2.status,
        verified_spans: evidence.quotes.length,
        next: "review_report"
      };
    });
  }
  assessmentSummary(row) {
    const facts = parseFacts(row);
    const evidence = this.evidence(row.id);
    const decision = this.decision(row.id);
    const visual = evidence?.actor === "agent" && evidence.payload.quotes.some(
      (quote) => quote.section === "table_figure" || quote.layout === "visual_check"
    );
    const issue = facts.issue ?? (evidence && evidence.assessment !== "supports" ? evidence.payload.issue ?? "semantic_" + evidence.assessment : null) ?? (visual ? "visual_confirmation_required" : null);
    return { facts, evidence, decision, issue };
  }
  view(auditId, offset, size2, local = false) {
    const audit = this.audit(auditId);
    const rows = this.citations(auditId);
    const { result } = this.revision(audit.revision_id);
    const { rules } = this.style(audit.style_id);
    const preview = this.plan(auditId, false);
    const show = local || this.modelAllowed();
    const selected = rows.slice(offset, offset + size2).map((row) => {
      const marker = result.markers[row.marker_index];
      const { facts, evidence, decision, issue } = this.assessmentSummary(row);
      const version = row.version_id ? this.catalog.version(row.version_id) : null;
      const sources = version ? this.catalog.records(version.id) : [];
      const fields = [
        "title",
        "authors",
        "year",
        "journal",
        "language",
        "volume",
        "pages",
        "identifiers"
      ];
      const conflicts = fields.filter(
        (field2) => new Set(
          sources.filter((record) => record.bib[field2] !== void 0).map((record) => stable(record.bib[field2]))
        ).size > 1
      );
      return {
        citation_id: row.id,
        position: row.marker_index + 1,
        claim_index: row.claim_index + 1,
        reference_index: row.ref_index + 1,
        location: marker ? { part: marker.paragraph, kind: result.scan.paragraphs[marker.paragraph].kind } : void 0,
        original: show && marker ? publicString(marker.original) : void 0,
        claim: show && marker ? publicString(marker.claims[row.claim_index]) : void 0,
        context: show && marker ? publicString(marker.context) : void 0,
        version_id: row.version_id,
        candidate_versions: facts.versions,
        availability: facts.availability,
        lookup: facts.lookup,
        publication_events: facts.publication,
        edition: version?.edition,
        conflicting_fields: conflicts,
        bibliographic_fields: show && version ? {
          title: publicString(version.bib.title),
          authors: version.bib.authors.map(publicString),
          year: version.bib.year,
          identifiers: version.bib.identifiers.filter((ref) => !["note", "local"].includes(ref.type)),
          sources: sources.map((record) => ({
            source: record.source,
            retrieved: record.retrieved,
            differences: fields.filter(
              (field2) => record.bib[field2] !== void 0 && stable(record.bib[field2]) !== stable(version.bib[field2])
            )
          }))
        } : void 0,
        relation_graph: version && show ? this.catalog.relationGraph(version.id).map((node) => ({
          version_id: node.version_id,
          events: node.events.map((event) => ({
            ...event,
            detail: publicString(event.detail),
            related: event.related.type === "local" ? void 0 : event.related
          }))
        })) : void 0,
        blob_hash: row.blob_hash,
        first_page: facts.link?.first_page,
        last_page: facts.link?.last_page,
        issue,
        recheck: facts.recheck,
        recheck_reason: facts.why,
        previous_citation_id: row.previous_id,
        assessment: evidence ? {
          status: evidence.assessment,
          scope: evidence.payload.scope,
          actor: evidence.actor,
          reason: show ? publicString(evidence.payload.reason) : void 0,
          quotes: evidence.payload.quotes.map(({ quote, ...span }) => ({
            ...span,
            quote: show ? publicString(quote) : void 0
          }))
        } : null,
        decision: decision ? {
          action: decision.action,
          carried: !!decision.carried_from,
          actor: local ? clean(decision.actor) : void 0,
          reason: local ? clean(decision.reason) : void 0
        } : null
      };
    });
    return {
      audit_id: auditId,
      project_id: audit.project_id,
      state: audit.state,
      reason: audit.reason,
      markers: result.markers.length,
      citations: rows.length,
      distinct_cited_works: preview.works,
      preview_numbers: preview.numbers,
      ranking: rules.order,
      diagnostics: result.diagnostics,
      conversion: result.scan.conversion,
      checks: selected,
      next_cursor: offset + size2 < rows.length ? offset + size2 : null,
      next: audit.state === "approved" || audit.state === "exported" ? "export_manuscript" : "open_review"
    };
  }
  expire(auditId, reason) {
    this.store.run(
      "UPDATE approvals SET state='expired',reason=? WHERE audit_id=? AND state='valid'",
      reason,
      auditId
    );
    this.store.run(
      "UPDATE audits SET state='needs_review',reason=?,updated=? WHERE id=? AND state IN ('needs_review','approved','exported')",
      reason,
      now(),
      auditId
    );
  }
  fingerprint(auditId) {
    const audit = this.audit(auditId);
    const revision = this.revision(audit.revision_id).row;
    const { row: style, rules } = this.style(audit.style_id);
    const rows = this.citations(auditId).map((row) => {
      const facts = parseFacts(row);
      const version = row.version_id ? this.catalog.version(row.version_id) : null;
      const links = version ? this.catalog.activeLinks(version.id) : [];
      const liveCandidates = facts.ref ? this.catalog.find(facts.ref).map((version2) => version2.id).sort() : [];
      const publications2 = facts.versions.map((id2) => ({ id: id2, graph: this.catalog.relationGraph(id2) }));
      return {
        id: row.id,
        version,
        facts,
        links,
        liveCandidates,
        publications: publications2,
        evidence: this.evidence(row.id),
        decision: this.decision(row.id)
      };
    });
    return sha(
      stable({
        audit: audit.id,
        revision: revision.input_hash,
        revisionId: revision.id,
        style: style.source_hash,
        rules,
        rows
      })
    );
  }
  async review(auditId, displayFingerprint, actor, inputs, finalize, acknowledged) {
    const audit = this.audit(auditId);
    await this.hooks.validateInputs(audit, false);
    this.assertRecordedIdentity(audit);
    const { rules } = this.style(audit.style_id);
    return this.store.tx(() => {
      ensure(
        this.project(audit.project_id).current_audit === auditId && this.audit(auditId).state === "needs_review",
        "audit_not_open_for_review",
        "Open the current audit awaiting review."
      );
      ensure(
        this.fingerprint(auditId) === displayFingerprint,
        "review_inputs_changed",
        "Reload the review window and inspect the changes."
      );
      const rows = this.citations(auditId);
      const mapped = new Map(inputs.map((input2) => [input2.citationId, input2]));
      ensure(
        mapped.size === inputs.length && [...mapped.keys()].every((key3) => rows.some((row) => row.id === key3)),
        "invalid_review_selection",
        "Choose a decision for a citation displayed in this review."
      );
      for (const row of rows) {
        const input2 = mapped.get(row.id);
        if (!input2) continue;
        this.mutable(row);
        if (input2.assessment) {
          const evidence = this.checked(row, input2.assessment);
          this.store.run(
            "INSERT INTO evidence VALUES (?,?,?,?,?,?)",
            id(),
            row.id,
            now(),
            "human",
            input2.assessment.status,
            json(evidence)
          );
        }
        const info = this.assessmentSummary(row);
        ensure(
          input2.action === "approve" || compact(input2.reason).length > 0,
          "review_reason_required",
          "Record a reason for the selected exception or change."
        );
        if (input2.action === "approve")
          ensure(
            !info.issue && (info.facts.availability === "bibliography_only" || info.evidence?.assessment === "supports" && info.evidence.payload.scope === "full_text"),
            "unresolved_citation",
            "Add exact evidence, revise the citation, or record an explicit exception."
          );
        if (input2.action === "exception")
          ensure(
            row.version_id && !(rules.lab?.policy.requireFullText && !["full_text", "bibliography_only"].includes(info.facts.availability)) && !(rules.lab?.policy.allowRetractionException === false && info.facts.issue === "retracted_version") && info.facts.issue !== "protected_location" && info.facts.issue !== "style_holds_material" && info.facts.issue !== "ambiguous_pdf" && !((info.facts.availability === "abstract_only" || info.evidence?.payload.scope === "abstract") && rules.abstractOnly === "hold"),
            "exception_unavailable",
            "Resolve the edition or protected document location first."
          );
        if (input2.action === "exclude")
          ensure(
            info.facts.issue !== "protected_location",
            "protected_document_range",
            "Remove the protected citation in the manuscript editor and rescan."
          );
        this.store.run(
          "INSERT INTO decisions VALUES (?,?,?,?,?,?,NULL)",
          id(),
          row.id,
          now(),
          actor,
          input2.action,
          input2.reason
        );
      }
      if (!finalize) return { state: "needs_review", saved: inputs.length };
      ensure(
        acknowledged,
        "approval_confirmation_required",
        "Confirm the current source and publication checks in the local form."
      );
      ensure(
        rows.length && rows.every(
          (row) => ["approve", "exception", "exclude"].includes(this.decision(row.id)?.action ?? "")
        ),
        "review_incomplete",
        "Record a decision for every citation before approving export."
      );
      if (rules.lab?.policy.requirePublicationCheck)
        ensure(
          rows.every((row) => {
            const facts = parseFacts(row);
            return this.decision(row.id)?.action === "exclude" || facts.availability === "bibliography_only" || facts.lookup.some((value) => /^(?:pubmed|crossref):ok$/u.test(value)) && facts.lookup.every(
              (value) => !/:(?:blocked|temporary_failure|invalid_response|offline)$/u.test(value)
            );
          }),
          "publication_check_required",
          "Run the required publication checks before final approval."
        );
      const result = this.revision(audit.revision_id).result;
      ensure(
        !result.diagnostics.some(
          (code) => [
            "duplicate_bibliography_label",
            "bibliography_multiline_paragraph",
            "bibliography_region_ambiguous"
          ].includes(code)
        ),
        "bibliography_requires_revision",
        "Correct the bibliography in the original editor and rescan."
      );
      const approvalId = id();
      this.store.run(
        "INSERT INTO approvals VALUES (?,?,?,?,?,'valid',NULL)",
        approvalId,
        auditId,
        now(),
        actor,
        this.fingerprint(auditId)
      );
      this.store.run("UPDATE audits SET state='approved',reason=NULL,updated=? WHERE id=?", now(), auditId);
      return { state: "approved", approval_id: approvalId, saved: inputs.length };
    });
  }
  plan(auditId, approved) {
    const audit = this.audit(auditId);
    const document = this.revision(audit.revision_id).result;
    const { rules } = this.style(audit.style_id);
    const rows = this.citations(audit.id);
    const markers = /* @__PURE__ */ new Map();
    const citations = /* @__PURE__ */ new Map();
    const exchangeVersions = /* @__PURE__ */ new Map();
    const works = /* @__PURE__ */ new Set();
    const ordered = [...rows].sort((a, b) => {
      if (rules.order !== "body_then_captions") return a.ordinal - b.ordinal;
      const caption = (row) => document.scan.paragraphs[document.markers[row.marker_index].paragraph].kind === "caption" ? 1 : 0;
      return caption(a) - caption(b) || a.ordinal - b.ordinal;
    });
    for (const row of ordered) {
      if (approved && this.decision(row.id)?.action === "exclude") continue;
      const values = markers.get(row.marker_index) ?? [];
      values.push(row);
      markers.set(row.marker_index, values);
      if (!row.version_id) continue;
      const version = this.catalog.version(row.version_id);
      works.add(version.workId);
      exchangeVersions.set(version.id, version);
      if (dispositionFor(version.bib, rules) === "list") citations.set(version.id, version);
    }
    const versions2 = [...citations.values()];
    if (rules.citation === "author_year") versions2.sort((a, b) => alphabetical(a.bib, b.bib));
    const numbering = new Map(versions2.map((version, i2) => [version.id, i2 + 1]));
    const authorLabels = /* @__PURE__ */ new Map();
    const groups = /* @__PURE__ */ new Map();
    if (rules.citation === "author_year") {
      for (const version of versions2) {
        const label2 = authorYear(version.bib);
        groups.set(label2, [...groups.get(label2) ?? [], version]);
      }
      for (const [label2, group] of groups)
        for (const [i2, version] of group.entries()) {
          authorLabels.set(version.id, group.length === 1 ? label2 : label2 + String.fromCharCode(97 + i2));
        }
    }
    const numbers = [];
    const edits = [];
    for (const [index, marker] of document.markers.entries()) {
      const selected = [...new Set((markers.get(index) ?? []).flatMap((row) => row.version_id ?? []))];
      const ranks = selected.flatMap((id2) => numbering.get(id2) ?? []);
      numbers.push(ranks.length === 1 ? ranks[0] : ranks.length ? ranks : null);
      const inline2 = selected.filter((id2) => !numbering.has(id2)).map((id2) => bibliographyEntry(this.catalog.version(id2).bib, rules));
      let formatted = ranks.length ? rules.citation === "author_year" ? "(" + selected.flatMap((id2) => authorLabels.get(id2) ?? []).join("; ") + ")" : numericLabel(ranks, rules) : "";
      if (inline2.length) formatted = [formatted, "(" + inline2.join("; ") + ")"].filter(Boolean).join(" ");
      if (approved && marker.protected.length === 0)
        edits.push({
          paragraph: marker.paragraph,
          start: marker.start,
          end: marker.end,
          original: marker.original,
          text: formatted,
          fingerprint: marker.fingerprint
        });
    }
    const bibliography = versions2.map((version, index) => {
      const label2 = authorLabels.get(version.id);
      const year = version.bib.year;
      const output = label2 && year && /[a-z]$/u.test(label2) && label2 !== authorYear(version.bib) ? { ...version.bib, year: year + label2.at(-1) } : version.bib;
      return bibliographyEntry(output, rules, rules.citation === "author_year" ? void 0 : index + 1);
    });
    const plan = {
      hash: document.scan.hash,
      edits,
      bibliography,
      bibliographyParagraphs: document.bibliographyParagraphs
    };
    return { numbers, works: works.size, versions: versions2, exchangeVersions: [...exchangeVersions.values()], plan };
  }
  publicationChecks(auditId) {
    return this.citations(auditId).map((row) => {
      const facts = parseFacts(row);
      const records = row.version_id ? this.catalog.records(row.version_id) : [];
      const successful = records.filter((record) => ["pubmed", "crossref", "openalex"].includes(record.source)).map((record) => ({ source: record.source, last_success: record.retrieved }));
      const status = facts.lookup.some(
        (item) => /:(?:blocked|temporary_failure|invalid_response|offline)$/u.test(item)
      ) ? "lookup_failed" : facts.lookup.some((item) => /^(?:pubmed|crossref):ok$/u.test(item)) ? "checked" : facts.lookup.some((item) => /:(?:not_found)$/u.test(item)) ? "unconfirmed" : "unchecked";
      return {
        position: row.marker_index + 1,
        claim: row.claim_index + 1,
        reference: row.ref_index + 1,
        version_id: row.version_id,
        decision: this.decision(row.id)?.action ?? null,
        status,
        lookup: facts.lookup,
        last_success: successful,
        events: facts.publication
      };
    });
  }
  history(projectId, offset, size2) {
    this.project(projectId);
    const rows = this.store.all(
      "SELECT * FROM audits WHERE project_id=? ORDER BY created DESC,rowid DESC LIMIT ? OFFSET ?",
      projectId,
      size2 + 1,
      offset
    );
    return {
      project_id: projectId,
      audits: rows.slice(0, size2).map((row) => ({
        audit_id: row.id,
        revision_id: row.revision_id,
        style_id: row.style_id,
        previous_audit_id: row.previous_id,
        state: row.state,
        reason: row.reason,
        created: row.created,
        citations: this.store.one(
          "SELECT count(*) n FROM citations WHERE audit_id=?",
          row.id
        ).n,
        exports: this.store.all(
          "SELECT id,state,created FROM exports WHERE audit_id=?",
          row.id
        )
      })),
      next_cursor: rows.length > size2 ? offset + size2 : null
    };
  }
};

// src/verification/manuscript.ts
var bibliographyHeading = /^(?:#{1,6}\s+)?(?:references|bibliography|literature cited|참고\s*문헌|인용\s*문헌)\s*:?\s*$/iu;
var numericHead = /^\s*(?:\[(\d{1,4})\]|(\d{1,4})[.)])\s+/u;
var nextSection = /^(?:#{1,6}\s+)?(?:appendix|supplement(?:ary)?|acknowledg(?:e)?ments?|figures?|tables?|figure legends?|figure captions?|부록|보충 자료|감사의 글|그림 설명|표 설명)(?:[\s.:(]|$)/iu;
var detectableId = /\b(?:doi\s*:|doi\.org\/|pmid\s*:?\s*\d)|\b10\.\d{4,9}\//iu;
var authorEntry = /^[\p{L}][\p{L}'’ -]{1,45},\s*(?:[A-Z]\b|[\p{L}]+,)/u;
var explicitBrackets = /\[(?:PMID|DOI|ISBN|PMCID)\s*:?\s+[^\]]+\]/giu;
var citationLabel = /^(?:\d{1,4})(?:\s*[-–]\s*\d{1,4})?(?:\s*[,;]\s*\d{1,4}(?:\s*[-–]\s*\d{1,4})?)*$/u;
var yearToken = /\b((?:18|19|20)\d{2}[a-z]?)\b/iu;
var segmenter = new Intl.Segmenter(void 0, { granularity: "sentence" });
function listEntry(text2, paragraph) {
  const head = text2.match(numericHead);
  const content = text2.slice(head?.[0].length ?? 0).trim();
  const doi = content.match(/(?:https?:\/\/(?:dx\.)?doi\.org\/|\bDOI\s*:?\s*)(10\.\d{4,9}\/[^\s<>\]]+)/iu);
  const pmid = content.match(/\bPMID\s*:?\s*(\d{1,10})\b/iu);
  const year = content.match(yearToken);
  const identifiers = [
    doi ? reference("doi", doi[1]) : null,
    pmid ? reference("pmid", pmid[1]) : null
  ].filter((item) => !!item);
  const authorPattern = content.match(
    /^([\p{L}][^.]{0,200}?)(?:\s*\(?((?:18|19|20)\d{2}[a-z]?)\)?[.,]|\.\s+)/iu
  );
  const titlePart = content.slice(authorPattern?.[0].length ?? 0).trim();
  const quotedTitle = content.match(/["“]([^"”]+)["”]/u)?.[1];
  const title = quotedTitle || titlePart.replace(/^(?:18|19|20)\d{2}[a-z]?\s*[.)]\s*/iu, "").split(/\.\s+(?=[\p{L}\d])/u)[0].replace(/\.$/u, "") || content;
  const author2 = authorPattern?.[1] || content.split(/[,(]/u)[0];
  const label2 = head?.[1] ?? head?.[2] ?? (year ? key(author2.split(/\s*,|\s+and\s+|\s*&\s*|\s+et al/iu)[0].replace(/\s+[A-Z]{1,4}$/u, "")) + " " + year[1].toLowerCase() : "");
  return {
    label: label2,
    text: content,
    paragraph,
    bib: {
      title,
      kind: "article",
      year: year?.[1].slice(0, 4),
      authors: author2 ? [author2] : [],
      identifiers
    }
  };
}
function nearby(text2, end, start) {
  const before = text2.slice(0, start).trimEnd();
  const after = text2.slice(end).trimStart();
  const sentences = [...segmenter.segment(before)].map((item) => item.segment.trim()).filter(Boolean);
  let latest = sentences.at(-1) ?? "";
  if (!latest || /^(?:[,.;:]|\[[^\]]+\])+$/u.test(latest)) latest = sentences.at(-2) ?? latest;
  if (!latest && after) latest = [...segmenter.segment(after)][0]?.segment.trim() ?? "";
  latest = latest.replace(explicitBrackets, " ").replace(/^\s*[,.;:]\s*/u, "").trim();
  const clauses = latest.split(/\s*;\s*|\s+(?:그리고|반면|whereas)\s+/iu).map(compact);
  const claims = clauses.length > 1 && clauses.every((value) => value.split(/\s+/u).length >= 3) ? clauses : [compact(latest)].filter(Boolean);
  return {
    claims: claims.length ? claims : [compact(latest) || "(claim unavailable)"],
    context: compact((sentences.at(-2) ?? "").slice(-220) + " " + after.slice(0, 220))
  };
}
function numeric(value) {
  if (!citationLabel.test(value.trim())) return [];
  const numbers = [];
  for (const part of value.split(/[,;]/u)) {
    const [left, right] = part.trim().split(/\s*[-–]\s*/u).map(Number);
    if (left === 0 || right !== void 0 && (right < left || right - left > 50)) return [];
    for (let count = left; count <= (right ?? left); count++) numbers.push(count);
  }
  return [...new Set(numbers)].map(String);
}
function statistical(text2, start, end) {
  const prefix = text2.slice(Math.max(0, start - 45), start);
  const suffix = text2.slice(end, end + 25);
  return /(?:\bCI\b|\bIQR\b|\bSD\b|\brange\b|\bTable\b|\bFig(?:ure)?\.?|\bEquation\b|신뢰\s*구간|범위|그림|표)\s*[:=]?\s*$/iu.test(
    prefix
  ) || /^(?:\s*%|\s+(?:mg|mm|cm|kg|years?|points?)\b)/iu.test(suffix);
}
function authors(value) {
  const parts = value.split(";").map((part) => part.trim());
  if (parts.some((part) => !part || !yearToken.test(part))) return [];
  return parts.map((part) => {
    const match = part.match(yearToken);
    const name = part.slice(0, match.index).trim().replace(/[,\s]+$/u, "").split(/\s+et\s+al\.?|\s+(?:and|&)\s+|,/iu)[0];
    return key(name) + " " + match[1].toLowerCase();
  }).filter((item) => new RegExp("^\\p{L}", "u").test(item));
}
function analyze(scan2, noteExists) {
  const entries = [];
  const markers = [];
  const diagnostics = /* @__PURE__ */ new Set();
  const bibliographyParagraphs = [];
  const heading = scan2.paragraphs.findIndex(
    (paragraph) => paragraph.kind === "body" && bibliographyHeading.test(paragraph.text.trim())
  );
  let bibliographyEnd = heading;
  if (heading >= 0) {
    bibliographyParagraphs.push(heading);
    for (let index = heading + 1; index < scan2.paragraphs.length; index++) {
      const paragraph = scan2.paragraphs[index];
      if (paragraph.kind !== "body") break;
      const text2 = paragraph.text.trim();
      if (/^\s*#{1,6}\s/u.test(text2) || nextSection.test(text2)) break;
      if (!text2) continue;
      const looksLikeEntry = numericHead.test(text2) || detectableId.test(text2) && text2.length < 2500 || yearToken.test(text2) && authorEntry.test(text2);
      if (!looksLikeEntry) {
        if (!entries.length || yearToken.test(text2) || /^[\p{L}]+,\s*[A-Z]\b/u.test(text2))
          diagnostics.add("bibliography_region_ambiguous");
        break;
      }
      bibliographyEnd = index;
      bibliographyParagraphs.push(index);
      let count = 0;
      const lines = paragraph.text.split(/\n(?=\s*(?:\[\d+\]|\d+[.)])\s+)/u);
      for (const line of lines)
        if (line.trim()) {
          entries.push(listEntry(line, index));
          count++;
        }
      if (count > 1 && scan2.outputFormat !== "md") diagnostics.add("bibliography_multiline_paragraph");
    }
  }
  const labels2 = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    if (!entry.label) {
      diagnostics.add("bibliography_entry_ambiguous");
      continue;
    }
    labels2.set(entry.label, [...labels2.get(entry.label) ?? [], entry]);
  }
  if ([...labels2.values()].some((items) => items.length > 1)) diagnostics.add("duplicate_bibliography_label");
  const identified = /* @__PURE__ */ new Set();
  const used = /* @__PURE__ */ new Set();
  for (const entry of entries) {
    const signature = entry.bib.identifiers.map((ref) => ref.type + ":" + ref.value).sort().join("|") || key(entry.bib.title);
    if (identified.has(signature)) diagnostics.add("duplicate_bibliography_record");
    identified.add(signature);
  }
  for (const [index, paragraph] of scan2.paragraphs.entries()) {
    if (heading >= 0 && index >= heading && index <= bibliographyEnd) continue;
    const text2 = paragraph.text;
    const add = (original, start, references, kind) => {
      if (!references.length && kind !== "field") return;
      const end = start + original.length;
      const protectedReasons = paragraph.protected.filter((span) => intersects(span, { start, end })).map((span) => span.reason);
      if (protectedReasons.some((reason) => reason.startsWith("markdown_"))) return;
      const scope = nearby(text2, end, start);
      markers.push({
        paragraph: index,
        start,
        end,
        original,
        references,
        kind,
        ...scope,
        protected: [...new Set(protectedReasons)],
        fingerprint: editFingerprint(paragraph, start, end)
      });
    };
    const labelRefs = (values) => values.map((label2) => {
      used.add(label2);
      const options2 = labels2.get(label2);
      if (options2?.length === 1)
        return options2[0].bib.identifiers[0] ?? { type: "local", value: "bibliography " + label2 };
      diagnostics.add(
        options2?.length ? "ambiguous_bibliography_link" : "body_citation_missing_from_bibliography"
      );
      return { type: "local", value: "unresolved bibliography " + label2 };
    });
    for (const match of text2.matchAll(/\[([^\[\]\r\n]{1,400})\]|\(([^()\r\n]{4,400})\)/gu)) {
      const content = (match[1] ?? match[2]).trim();
      const start = match.index;
      const end = start + match[0].length;
      if (match[1]) {
        const wholeNote = noteExists(content) ? reference("note", content) : null;
        const whole = wholeNote || (!/[;,]\s*(?:PMID|DOI)\b/iu.test(content) ? explicitReference(content) : null);
        const split = content.split(/\s*[;|,]\s*/u);
        const parts = split.map(
          (item) => explicitReference(item) ?? (noteExists(item) ? reference("note", item) : null)
        );
        if (whole) {
          add(match[0], start, [whole], "marker");
          continue;
        }
        if (split.length > 1 && parts.every(Boolean)) {
          add(match[0], start, parts, "marker");
          continue;
        }
        if (parts.some(Boolean) || /^(?:PMID|DOI|ISBN)\b/iu.test(content)) {
          diagnostics.add("unresolved_marker_component");
          add(
            match[0],
            start,
            parts.map((item, i2) => item ?? { type: "local", value: "unresolved marker " + sha(split[i2]) }),
            "marker"
          );
          continue;
        }
        const numbers = heading >= 0 ? numeric(content) : [];
        if (numbers.length && !statistical(text2, start, end)) {
          add(match[0], start, labelRefs(numbers), "numbered");
          continue;
        }
      }
      const names = heading >= 0 ? authors(content) : [];
      if (names.length && names.some((name) => labels2.has(name)))
        add(match[0], start, labelRefs(names), "author_year");
    }
    for (const protectedRange of paragraph.protected) {
      if (!/field|fldSimple/u.test(protectedRange.reason) || protectedRange.end <= protectedRange.start || markers.some((marker) => marker.paragraph === index && intersects(marker, protectedRange)))
        continue;
      add(text2.slice(protectedRange.start, protectedRange.end), protectedRange.start, [], "field");
      diagnostics.add("existing_citation_field");
    }
  }
  if ([...labels2.keys()].some((label2) => !used.has(label2)))
    diagnostics.add("bibliography_entries_without_body_citations");
  return {
    scan: scan2,
    markers: markers.sort((a, b) => a.paragraph - b.paragraph || a.start - b.start),
    entries,
    bibliographyParagraphs,
    diagnostics: [...diagnostics]
  };
}

// src/core/engine.ts
var roleExtensions = {
  manuscript: /* @__PURE__ */ new Set([".docx", ".doc", ".hwpx", ".hwp", ".md", ".markdown"]),
  style: /* @__PURE__ */ new Set([".pdf", ".md", ".txt", ".json"]),
  references: /* @__PURE__ */ new Set([".ris", ".bib", ".bibtex", ".xml", ".json"]),
  note: /* @__PURE__ */ new Set([".md", ".txt"])
};
var STYLE_MAX = 12 * 1024 * 1024;
var IMPORT_MAX = 8 * 1024 * 1024;
var styleId = (rules, sourceHash, grantId) => sha(stable({ rules, sourceHash, grantId })).slice(0, 32);
var Engine = class _Engine {
  constructor(store, assets2, sources) {
    this.store = store;
    this.extractor = new Extractor(assets2);
    this.documents = new Documents(store.home, assets2);
    this.catalog = new Catalog(store);
    this.jobs = new Jobs(store);
    this.index = new Indexer(store, this.jobs, this.catalog, this.extractor);
    this.sources = sources ?? new RemoteSources(store);
    this.audits = new Audits(store, this.jobs, this.catalog, this.index, {
      resolve: (ref, external, fullText, signal, projectId) => this.resolveForAudit(ref, external, fullText, signal, projectId),
      validateInputs: (audit, refresh) => this.validateAudit(audit, refresh)
    });
    this.jobs.kick();
  }
  store;
  documents;
  extractor;
  catalog;
  jobs;
  index;
  audits;
  sources;
  static async open(assets2, options2 = {}) {
    const store = await Store.open(options2.home ?? defaultHome(), options2.create);
    return new _Engine(store, assets2, options2.sources);
  }
  async close() {
    await this.jobs.close();
    await this.extractor.close();
    this.store.close();
  }
  async doctor() {
    return {
      version: VERSION,
      node: process.versions.node,
      platform: process.platform,
      architecture: process.arch,
      ...this.store.about(),
      pdf_worker: EXTRACTOR,
      formats: await this.documents.doctor(),
      policy: this.store.get("policy"),
      next: "setup_status"
    };
  }
  offlineOnly() {
    return this.store.one("SELECT value FROM settings WHERE key='offline_only'")?.value === "true";
  }
  policy() {
    const policy = this.store.get("policy");
    return this.offlineOnly() ? { ...policy, externalMetadata: false, publicFullText: false } : policy;
  }
  policyStamp() {
    return this.store.one("SELECT value FROM settings WHERE key='policy_revision'")?.value ?? "initial";
  }
  localPolicy(policy) {
    const next = this.offlineOnly() ? { ...policy, externalMetadata: false, publicFullText: false } : policy;
    this.store.tx(() => {
      if (stable(this.policy()) === stable(next)) return;
      this.store.set("policy", next);
      this.store.set("policy_revision", id());
      this.store.run("DELETE FROM requests WHERE result IS NOT NULL");
    });
  }
  async localGrant(role, selected) {
    const kind = role === "library" || role === "output" ? "directory" : "file";
    const path = await canonical(selected, kind);
    ensure(
      !inside(this.store.home, path) && (kind !== "directory" || !inside(path, this.store.home)),
      "data_home_grant_overlap",
      "Select a research folder outside the shared med-ref data directory."
    );
    const allowed = roleExtensions[role];
    ensure(
      !allowed || allowed.has(extname3(path).toLowerCase()),
      "unsupported_grant_format",
      "Choose a supported file extension for this role."
    );
    return this.store.tx(() => {
      const row = this.store.one("SELECT * FROM grants WHERE role=? AND path=?", role, path);
      if (row) {
        this.store.run("UPDATE grants SET active=1 WHERE id=?", row.id);
        return row.id;
      }
      const grantId = id();
      this.store.run("INSERT INTO grants VALUES (?,?,?,?,?)", grantId, role, path, 1, now());
      return grantId;
    });
  }
  localRevoke(grantId) {
    const grant = this.store.grant(grantId);
    this.store.tx(() => {
      this.store.run("UPDATE grants SET active=0 WHERE id=?", grant.id);
      if (grant.role === "library")
        this.store.run("UPDATE roots SET status='unindexed' WHERE id=?", grant.id);
    });
  }
  setupStatus(offset = 0, size2 = 30) {
    const grants = this.store.all(
      "SELECT id,role,path,ROW_NUMBER() OVER (PARTITION BY role ORDER BY created,id) ordinal FROM grants WHERE active=1 ORDER BY created,id LIMIT ? OFFSET ?",
      size2 + 1,
      offset
    );
    return {
      ...this.store.about(),
      policy: this.policy(),
      grants: grants.slice(0, size2).map((row) => ({
        grant_id: row.id,
        role: row.role,
        ordinal: row.ordinal,
        extension: row.role === "library" || row.role === "output" ? null : extname3(row.path).toLowerCase()
      })),
      roots: this.index.roots().slice(offset, offset + size2).map((root) => ({ root_id: root.id, status: root.status, recursive: !!root.recursive })),
      next_cursor: grants.length > size2 ? offset + size2 : null,
      next: "register_library"
    };
  }
  async importReferences(grantId) {
    const grant = this.store.grant(grantId);
    ensure(
      grant.role === "references" || grant.role === "note",
      "grant_required",
      "Select a bibliography or note in local setup."
    );
    const file = await stableFile(grant.path, IMPORT_MAX);
    const content = utf8(file.bytes);
    if (grant.role === "note") {
      const label2 = basename(grant.path, extname3(grant.path));
      const lines = content.split(/\r?\n/u);
      const heading = lines.find((line) => /^#\s+\S/u.test(line))?.replace(/^#\s+/u, "").trim();
      const value = (name) => lines.find((line) => line.toLowerCase().startsWith(name + ":"))?.slice(name.length + 1).trim();
      const standard = /^(?:ISO|IEC|ASTM|KS|ANSI)\b/iu.test(label2) || value("kind") === "standard";
      const kind = standard ? "standard" : "other";
      const ids = [{ type: "note", value: label2 }];
      for (const line of lines.slice(0, 20)) {
        const ref = explicitReference(line.trim());
        if (ref) ids.push(ref);
      }
      const version = this.catalog.save(
        {
          bib: {
            title: value("title") || heading || label2,
            kind,
            authors: value("author") ? [value("author")] : [],
            year: value("year") ?? (standard ? content.match(/\b(19|20)\d{2}\b/u)?.[0] : void 0),
            bibliographyOnly: standard || /^(?:true|yes)$/iu.test(value("bibliography_only") ?? ""),
            identifiers: ids
          },
          key: grantId,
          events: [],
          edition: "unknown"
        },
        "note",
        { distinct: !ids.some((ref) => !["local", "note"].includes(ref.type)) }
      );
      return { imported: 1, version_ids: [version.id], warnings: [], next: "scan_manuscript" };
    }
    const extension = extname3(grant.path).toLowerCase();
    const imported = extension === ".json" ? { records: parse(external_exports.array(sourceRecordSchema).max(5e3), JSON.parse(content)), warnings: [] } : parseExchange(content, extension === ".ris" ? "ris" : extension === ".xml" ? "xml" : "bib");
    const versions2 = this.store.tx(() => {
      this.store.grant(grantId, "references");
      return imported.records.map((record) => this.catalog.put(record, "imported"));
    });
    return {
      imported: versions2.length,
      version_ids: versions2.slice(0, 50).map((item) => item.id),
      ambiguous: versions2.filter(
        (item) => item.bib.identifiers.some((ref) => this.catalog.find(ref).length > 1)
      ).length,
      warnings: imported.warnings.slice(0, 30).map(publicString),
      next: "resolve_reference"
    };
  }
  async prepareStyle(input2) {
    let sourceHash = null;
    let embedded = {};
    let sourceType = null;
    if (input2.grantId) {
      const grant = this.store.grant(input2.grantId, "style");
      const file = await stableFile(grant.path, STYLE_MAX);
      sourceHash = file.hash;
      sourceType = extname3(grant.path).slice(1).toLowerCase();
      if (sourceType === "json") embedded = JSON.parse(utf8(file.bytes));
      else
        ensure(
          input2.preset || input2.rules?.journal,
          "style_rules_required",
          "Read the selected guidelines and supply the structured journal rules."
        );
    }
    const base = input2.preset === "journal_of_oral_science_2026_06" ? oralScience : standardStyle;
    const currentStyle = input2.projectId ? this.audits.project(input2.projectId).current_style : null;
    const labId = input2.labRulesId ?? (currentStyle ? this.audits.style(currentStyle).rules.lab?.grantId : void 0);
    let lab;
    if (labId) {
      const granted = this.store.grant(labId, "style");
      ensure(
        extname3(granted.path).toLowerCase() === ".json",
        "invalid_lab_rules",
        "Select a structured JSON file for the lab policy."
      );
      const file = await stableFile(granted.path, STYLE_MAX);
      lab = {
        sourceHash: file.hash,
        grantId: labId,
        policy: parse(labRulesSchema, JSON.parse(utf8(file.bytes)))
      };
    }
    const rules = parse(rulesSchema.strict(), { ...base, ...embedded, ...input2.rules, lab });
    if (lab?.policy.abstractOnly === "hold") rules.abstractOnly = "hold";
    const prepared = styleId(rules, sourceHash, input2.grantId);
    this.store.tx(() => {
      this.store.run(
        "INSERT OR IGNORE INTO styles VALUES (?,?,?,?,?)",
        prepared,
        now(),
        input2.grantId ?? null,
        sourceHash,
        json(rules)
      );
      if (input2.projectId) {
        const project = this.audits.project(input2.projectId);
        if (project.current_style !== prepared && project.current_audit)
          this.audits.expire(project.current_audit, "style_changed");
        this.store.run("UPDATE projects SET current_style=? WHERE id=?", prepared, project.id);
      }
    });
    const differences = Object.keys(rules).filter(
      (field2) => stable(rules[field2]) !== stable(base[field2])
    );
    return {
      style_id: prepared,
      source_hash: sourceHash,
      source_type: sourceType,
      preset: input2.preset ?? "numbered",
      rule_fields_changed: differences,
      citation: rules.citation,
      style_engine: "structured_rules",
      rules_source: sourceType === "json" ? "structured_file" : input2.rules ? "supplied_rules" : "preset",
      next: "start_audit"
    };
  }
  async styleContext(grantId, page2, offset, size2) {
    ensure(
      this.audits.modelAllowed(),
      "local_review_required",
      "Read the journal rules in the local setup window."
    );
    const grant = this.store.grant(grantId, "style");
    const file = await stableFile(grant.path, STYLE_MAX);
    let text2;
    let pages = 1;
    if (extname3(grant.path).toLowerCase() === ".pdf") {
      const pdf = await this.extractor.extract(file.bytes);
      pages = pdf.pages.length;
      ensure(page2 <= pages, "invalid_page", "Select a physical page within the rules document.");
      text2 = pdf.pages[page2 - 1].raw;
    } else {
      ensure(page2 === 1, "invalid_page", "Use page 1 for a text rules file.");
      text2 = utf8(file.bytes);
    }
    ensure(
      this.audits.modelAllowed(),
      "local_review_required",
      "Read the journal rules in the local setup window."
    );
    return {
      page: page2,
      pages,
      source_hash: file.hash,
      offset,
      text: publicString(text2.slice(offset, offset + size2)),
      next_cursor: offset + size2 < text2.length ? offset + size2 : null
    };
  }
  async scanManuscript(grantId, projectId) {
    const grant = this.store.grant(grantId, "manuscript");
    const scan2 = await this.documents.scan(grant.path);
    const document = analyze(scan2, (label2) => this.catalog.notes(label2).length > 0);
    ensure(
      document.markers.length <= 5e3 && document.scan.paragraphs.length <= 4e4,
      "manuscript_size_limit",
      "Split the manuscript into smaller working copies."
    );
    return this.store.tx(() => {
      if (projectId) this.audits.project(projectId);
      const existing = projectId ? this.audits.project(projectId) : this.store.one(
        "SELECT id,current_revision,current_audit FROM projects WHERE grant_id=? ORDER BY created DESC LIMIT 1",
        grantId
      );
      const project = existing?.id ?? id();
      if (!existing)
        this.store.run("INSERT INTO projects VALUES (?,?,?,NULL,NULL,NULL,'{}')", project, now(), grantId);
      const prior = existing?.current_revision ? this.audits.revision(existing.current_revision) : null;
      const same2 = prior?.row.input_hash === scan2.hash && prior.row.grant_id === grantId && stable(prior.result.markers) === stable(document.markers);
      const revision = same2 ? prior.row.id : id();
      if (!same2) {
        if (existing?.current_audit) this.audits.expire(existing.current_audit, "manuscript_changed");
        this.store.run(
          "INSERT INTO revisions VALUES (?,?,?,?,?,?)",
          revision,
          project,
          now(),
          grantId,
          scan2.hash,
          json(document)
        );
        this.store.run(
          "UPDATE projects SET current_revision=?,grant_id=? WHERE id=?",
          revision,
          grantId,
          project
        );
        for (const entry of document.entries) {
          if (!entry.label) continue;
          const strong2 = entry.bib.identifiers;
          this.catalog.put(
            {
              bib: {
                ...entry.bib,
                identifiers: [...strong2, { type: "local", value: "bibliography " + entry.label }]
              },
              edition: "unknown",
              events: [],
              key: revision + ":" + entry.label
            },
            "manuscript",
            { distinct: !strong2.length }
          );
        }
      }
      return {
        project_id: project,
        revision_id: revision,
        format: scan2.format,
        output_format: scan2.outputFormat,
        markers: document.markers.length,
        protected_markers: document.markers.filter((marker) => marker.protected.length).length,
        bibliography_entries: document.entries.length,
        diagnostics: document.diagnostics,
        conversion: scan2.conversion,
        next: "prepare_style"
      };
    });
  }
  async saveLookups(lookup) {
    return this.store.tx(() => {
      if (!this.policy().externalMetadata) return [];
      return lookup.flatMap(
        (result) => result.records.flatMap((record) => {
          const parsed = sourceRecordSchema.safeParse(record);
          return parsed.success ? [this.catalog.put(parsed.data, result.source)] : [];
        })
      );
    });
  }
  async resolveForAudit(ref, external, fullText, signal, projectId) {
    const normalized = reference(ref.type, ref.value);
    if (!normalized) return { ids: [], lookup: [] };
    const synthetic = normalized.type === "doi" && normalized.value.startsWith("10.0000/") || this.catalog.find(normalized).some(
      (version) => version.bib.identifiers.some((id2) => id2.type === "doi" && id2.value.startsWith("10.0000/"))
    );
    const externalAllowed = (!synthetic || !(this.sources instanceof RemoteSources)) && !signal.aborted;
    const lookup = external && this.policy().externalMetadata && externalAllowed ? await this.sources.resolve(normalized) : [];
    if (lookup.length) {
      ensure(!signal.aborted, "job_interrupted", "Resume the audit from its saved inputs.");
      await this.saveLookups(lookup);
      await this.resolveRelated(normalized, signal);
    }
    let ids = this.catalog.find(normalized);
    if (normalized.type === "local" && normalized.value.startsWith("bibliography ") && projectId) {
      const revisionId = this.audits.project(projectId).current_revision;
      if (revisionId)
        ids = ids.filter(
          (version) => this.catalog.records(version.id).some((record) => record.key.startsWith(revisionId + ":"))
        );
    }
    let availability;
    if (ids.length === 1 && fullText && this.policy().publicFullText && externalAllowed && !this.catalog.activeLinks(ids[0].id).length && !ids[0].bib.bibliographyOnly) {
      const found = await this.sources.publicCopy(ids[0].bib);
      availability = found.status;
      if (found.bytes && this.policy().publicFullText && !signal.aborted) {
        try {
          const hash2 = sha(found.bytes);
          const result = await this.extractor.extract(found.bytes, signal);
          this.store.tx(() => this.index.saveBlob(hash2, result, true));
          const matches = this.store.one(
            "SELECT 1 FROM file_links WHERE hash=? AND version_id=? AND status IN ('matched','confirmed')",
            hash2,
            ids[0].id
          );
          if (matches && this.policy().publicFullText) {
            const directory = await privateDir(join5(this.store.home, "public-pdf"));
            const cachedPath = join5(directory, hash2 + ".pdf");
            await writeFile2(cachedPath, found.bytes, { mode: 384, flag: "wx" }).catch((error) => {
              if (error.code !== "EEXIST") throw error;
            });
            const cached = await stableFile(cachedPath, PDF_MAX, directory).catch(() => null);
            if (cached?.hash !== hash2)
              this.store.run("UPDATE cache_files SET state='corrupt' WHERE hash=?", hash2);
            ensure(
              cached?.hash === hash2,
              "public_cache_integrity_failed",
              "Retry after restoring the med-ref cache directory."
            );
            this.store.run(
              "INSERT OR REPLACE INTO cache_files VALUES (?,NULL,?,?)",
              hash2,
              "ready",
              found.source ?? "public_repository"
            );
          } else availability = "identity_not_confirmed";
        } catch (error) {
          availability = failure(error).code;
        }
      }
    }
    return {
      ids,
      lookup: lookup.length ? lookup.map((item) => item.source + ":" + item.status) : ["publication_status_unchecked"],
      availability
    };
  }
  async resolveRelated(initial, signal) {
    const visited = new Set(
      this.catalog.find(initial).flatMap((version) => version.bib.identifiers.map((ref) => ref.type + ":" + ref.value))
    );
    visited.add(initial.type + ":" + initial.value);
    const pending = this.catalog.find(initial).flatMap(
      (version) => this.catalog.events(version.id).map((event) => ({ ref: event.related, depth: 1 }))
    );
    let reads = 0;
    while (pending.length && reads < 6 && !signal.aborted && this.policy().externalMetadata) {
      const { ref, depth } = pending.shift();
      const key3 = ref.type + ":" + ref.value;
      if (visited.has(key3) || !["pmid", "doi", "pmcid"].includes(ref.type)) continue;
      const known = this.catalog.find(ref);
      if (this.sources instanceof RemoteSources && (ref.value.startsWith("10.0000/") || known.some(
        (version) => version.bib.identifiers.some((item) => item.type === "doi" && item.value.startsWith("10.0000/"))
      )))
        continue;
      visited.add(key3);
      reads++;
      const resolved = await this.sources.resolve(ref);
      ensure(!signal.aborted, "job_interrupted", "Resume the audit from its saved inputs.");
      await this.saveLookups(resolved);
      const versions2 = this.catalog.find(ref);
      for (const version of versions2) {
        for (const identity of version.bib.identifiers) visited.add(identity.type + ":" + identity.value);
        if (depth < 2)
          pending.push(
            ...this.catalog.events(version.id).map((event) => ({ ref: event.related, depth: depth + 1 }))
          );
      }
    }
  }
  versionSummary(version) {
    const show = this.audits.modelAllowed();
    const events = this.catalog.events(version.id);
    return {
      version_id: version.id,
      work_id: version.workId,
      edition: version.edition,
      kind: version.bib.kind,
      pdf_count: this.catalog.activeLinks(version.id).length,
      publication_events: events.map((item) => item.kind),
      title: show ? publicString(version.bib.title) : void 0,
      authors: show ? version.bib.authors.map(publicString) : void 0,
      year: show ? version.bib.year : void 0,
      identifiers: show ? version.bib.identifiers.filter((ref) => !["note", "local"].includes(ref.type)) : void 0,
      sources: [
        ...new Map(
          this.catalog.records(version.id).map((row) => [row.source, { source: row.source, retrieved: row.retrieved }])
        ).values()
      ]
    };
  }
  async resolveReference(ref, external = false, fullText = false) {
    const result = await this.resolveForAudit(ref, external, fullText, new AbortController().signal);
    return {
      versions: result.ids.map((item) => this.versionSummary(item)),
      lookup: result.lookup,
      availability: result.availability,
      index_incomplete: this.index.statusIncomplete(),
      next: result.ids.length === 1 ? "scan_manuscript" : "setup"
    };
  }
  async searchLiterature(query, sources, offset, size2) {
    const local = sources.includes("local") ? this.catalog.search(query, offset, size2 + 1) : [];
    const wanted = sources.filter((source2) => source2 !== "local");
    const remote = wanted.length && this.policy().externalMetadata ? await this.sources.search(publicString(query), wanted, size2, offset) : [];
    const imported = await this.saveLookups(remote);
    const all = new Map([...local.slice(0, size2), ...imported].map((version) => [version.id, version]));
    const searchId = id();
    this.store.run(
      "INSERT INTO searches VALUES (?,?,?,?,?,NULL)",
      searchId,
      now(),
      query,
      json(sources),
      json([...all.keys()])
    );
    return {
      search_id: searchId,
      candidates: [...all.values()].slice(0, 40).map((item) => this.versionSummary(item)),
      sources: remote.map(({ source: source2, status, checked, lastSuccess }) => ({
        source: source2,
        status,
        checked,
        last_success: lastSuccess
      })),
      external_blocked: wanted.length > 0 && !this.policy().externalMetadata,
      next_cursor: local.length > size2 || remote.some((item) => item.records.length === size2) ? offset + size2 : null,
      next: "resolve_reference"
    };
  }
  localLink(versionId, hash2, first, last) {
    ensure(
      this.index.paths(hash2).length || this.store.one("SELECT 1 FROM cache_files WHERE hash=? AND state='ready'", hash2),
      "unregistered_pdf",
      "Select a PDF from the current registered index."
    );
    this.store.tx(() => this.catalog.attach(versionId, hash2, first, last, "human"));
  }
  localMetadata(input2, reason) {
    ensure(
      compact(reason),
      "metadata_reason_required",
      "Record the source or reason for the bibliographic choice."
    );
    return this.catalog.save(parse(sourceRecordSchema, input2), "manual", { reason });
  }
  localDraft(auditId) {
    const plan = this.audits.plan(auditId, false);
    const { rules } = this.audits.style(this.audits.audit(auditId).style_id);
    return {
      bibliography: plan.plan.bibliography,
      rules: clean(rules.journal),
      diagnostic: "Draft for local review"
    };
  }
  async validateAudit(audit, refreshPublication) {
    const invalidate = (code, recovery) => {
      this.store.tx(() => this.audits.expire(audit.id, code));
      throw new Fault(code, recovery);
    };
    const unavailable = (code, recovery) => {
      this.store.run("UPDATE audits SET reason=?,updated=? WHERE id=?", code, now(), audit.id);
      throw new Fault(code, recovery);
    };
    const project = this.audits.project(audit.project_id);
    if (project.current_audit !== audit.id || project.current_revision !== audit.revision_id || project.current_style !== audit.style_id)
      invalidate("audit_superseded", "Start a new audit on the current manuscript and style.");
    const rev2 = this.audits.revision(audit.revision_id).row;
    const { row: style, rules } = this.audits.style(audit.style_id);
    const manuscript = await this.inputHash(rev2.grant_id, "manuscript", MANUSCRIPT_MAX);
    if (manuscript === null)
      unavailable("manuscript_unavailable", "Reconnect the manuscript location or restore its local grant.");
    if (manuscript !== rev2.input_hash)
      invalidate("manuscript_changed", "Rescan the manuscript and review its changes.");
    if (style.grant_id) {
      const hash2 = await this.inputHash(style.grant_id, "style", STYLE_MAX);
      if (hash2 === null)
        unavailable("style_unavailable", "Reconnect the style source or restore its local grant.");
      if (hash2 !== style.source_hash)
        invalidate("style_changed", "Prepare the updated journal rules and start a new audit.");
    }
    if (rules.lab) {
      const hash2 = await this.inputHash(rules.lab.grantId, "style", STYLE_MAX);
      if (hash2 === null)
        unavailable("lab_rules_unavailable", "Reconnect the lab rules file or restore its local grant.");
      if (hash2 !== rules.lab.sourceHash)
        invalidate("lab_rules_changed", "Prepare the updated lab rules and start a new audit.");
    }
    const rows = this.audits.citations(audit.id);
    const hashes = [
      ...new Set(
        rows.filter((row) => this.audits.decision(row.id)?.action !== "exclude").flatMap((row) => row.blob_hash ?? [])
      )
    ];
    for (const hash2 of hashes) {
      const state = await this.index.inspectBlob(hash2);
      if (state === "changed")
        invalidate("pdf_changed", "Refresh the PDF index and review the evidence again.");
      if (state === "unavailable")
        unavailable("pdf_unavailable", "Reconnect the original PDF location and retry the approval check.");
    }
    if (refreshPublication) {
      const roots = this.index.roots().map((root) => this.index.refresh(root.id));
      for (const jobId of roots) await this.jobs.wait(jobId);
      if (this.policy().externalMetadata && fromJson(audit.summary).external) {
        const ids = new Set(rows.flatMap((row) => row.version_id ?? []));
        for (const versionId of ids) {
          const version = this.catalog.version(versionId);
          const ref = version.bib.identifiers.find((item) => item.type === "pmid" || item.type === "doi");
          if (!ref || this.sources instanceof RemoteSources && version.bib.identifiers.some(
            (item) => item.type === "doi" && item.value.startsWith("10.0000/")
          ))
            continue;
          const statuses2 = await this.sources.resolve(ref, true);
          await this.saveLookups(statuses2);
          if (statuses2.some(
            (item) => ["blocked", "temporary_failure", "invalid_response", "offline"].includes(item.status)
          )) {
            unavailable(
              "publication_recheck_unavailable",
              "Retry publication lookup when the source is reachable."
            );
          }
        }
      }
    }
    try {
      this.audits.assertRecordedIdentity(audit);
    } catch (error) {
      const issue = failure(error);
      invalidate(issue.code, issue.recovery);
    }
    if (this.audits.project(audit.project_id).current_audit !== audit.id)
      invalidate("audit_superseded", "Open the current audit.");
    this.store.run(
      "UPDATE audits SET reason=NULL WHERE id=? AND reason IN ('manuscript_unavailable','pdf_unavailable','style_unavailable','lab_rules_unavailable')",
      audit.id
    );
    if (refreshPublication)
      this.store.run(
        "UPDATE audits SET reason=NULL WHERE id=? AND reason='publication_recheck_unavailable'",
        audit.id
      );
  }
  async inputHash(grantId, role, max2) {
    try {
      const grant = this.store.grant(grantId, role);
      return (await stableFile(grant.path, max2)).hash;
    } catch {
      return null;
    }
  }
  async reviewStatus(auditId) {
    const current = this.audits.audit(auditId);
    let approval = this.store.one(
      "SELECT id,fingerprint,actor,created FROM approvals WHERE audit_id=? AND state='valid' ORDER BY created DESC LIMIT 1",
      auditId
    );
    let temporarilyBlocked = false;
    if (approval) {
      try {
        await this.validateAudit(current, false);
        temporarilyBlocked = this.audits.audit(auditId).reason === "publication_recheck_unavailable";
        if (this.audits.fingerprint(auditId) !== approval.fingerprint) {
          this.store.tx(() => this.audits.expire(auditId, "review_inputs_changed"));
          approval = void 0;
        }
      } catch (error) {
        temporarilyBlocked = failure(error).code.endsWith("_unavailable");
        if (!temporarilyBlocked) approval = void 0;
      }
    }
    const audit = this.audits.audit(auditId);
    const blocked = this.audits.citations(auditId).filter(
      (row) => !["approve", "exception", "exclude"].includes(this.audits.decision(row.id)?.action ?? "")
    ).length;
    return {
      audit_id: auditId,
      state: audit.state,
      reason: audit.reason,
      approved: !!approval && !temporarilyBlocked,
      approval_preserved: !!approval && temporarilyBlocked,
      approval_id: approval?.id,
      requires_decision: blocked,
      next: temporarilyBlocked ? "restore_inputs" : approval ? "export_manuscript" : audit.reason ? "start_audit" : "open_review"
    };
  }
  async export(auditId, outputId, mode, formats) {
    const audit = this.audits.audit(auditId);
    const output = this.store.grant(outputId, "output");
    const approval = this.store.one(
      "SELECT id,fingerprint,actor,created FROM approvals WHERE audit_id=? AND state='valid' ORDER BY created DESC LIMIT 1",
      auditId
    );
    ensure(
      approval && ["approved", "exported"].includes(audit.state),
      "human_approval_required",
      "Obtain final approval in the local review window."
    );
    const validate = async (refresh) => {
      await this.validateAudit(audit, refresh);
      const valid = this.store.one("SELECT 1 FROM approvals WHERE id=? AND state='valid'", approval.id);
      if (!valid || this.audits.fingerprint(audit.id) !== approval.fingerprint) {
        this.store.tx(() => this.audits.expire(audit.id, "review_inputs_changed"));
        throw new Fault("review_inputs_changed", "Rerun the audit and review the changed inputs.");
      }
      ensure(
        this.store.grant(outputId, "output").path === output.path,
        "output_grant_changed",
        "Select a current output folder in local setup."
      );
      await exactPath(output.path, "directory");
    };
    await validate(true);
    const exportId = id();
    const prefix = "med-ref-" + exportId.slice(0, 14);
    const staging = await mkdtemp2(join5(output.path, ".med-ref-"));
    const published = /* @__PURE__ */ new Map();
    this.store.run(
      "INSERT INTO exports VALUES (?,?,?,?,?,'staging','{}',NULL)",
      exportId,
      audit.id,
      approval.id,
      outputId,
      now()
    );
    try {
      const planned = this.audits.plan(audit.id, true);
      const artifacts = [];
      const result = this.audits.revision(audit.revision_id).result;
      let validation = null;
      if (mode === "manuscript") {
        const rev2 = this.audits.revision(audit.revision_id).row;
        const grant = this.store.grant(rev2.grant_id, "manuscript");
        const copy = await this.documents.apply(grant.path, result.scan, planned.plan);
        artifacts.push({ extension: copy.extension, content: copy.data });
        validation = copy.validation;
      }
      const warnings = [];
      for (const extension of new Set(formats)) {
        const exchange2 = writeExchange(
          planned.exchangeVersions.map((version) => version.bib),
          extension
        );
        artifacts.push({ extension, content: bytes(clean(exchange2.text)) });
        warnings.push(...exchange2.warnings.map(clean));
      }
      ensure(artifacts.length > 0, "empty_export", "Choose the manuscript or an exchange format to export.");
      const files = artifacts.map((item) => ({
        file: prefix + "." + item.extension,
        format: item.extension,
        sha256: sha(item.content)
      }));
      const report = {
        export_id: exportId,
        approval_id: approval.id,
        audit_id: audit.id,
        revision_id: audit.revision_id,
        style_id: audit.style_id,
        files,
        manuscript_validation: validation,
        visual_status: mode === "manuscript" ? "requires_local_inspection" : null,
        original_hash: result.scan.hash,
        bibliography_count: planned.versions.length,
        exchange_count: planned.exchangeVersions.length,
        conversion: result.scan.conversion,
        warnings,
        publication_checks: this.audits.publicationChecks(audit.id),
        unresolved: this.audits.citations(audit.id).flatMap((row) => {
          const info = this.audits.assessmentSummary(row);
          return info.decision?.action === "exception" || info.decision?.action === "exclude" ? [
            {
              position: row.marker_index + 1,
              reason: clean(info.decision.reason),
              action: info.decision.action,
              issue: info.issue
            }
          ] : [];
        })
      };
      artifacts.push({ extension: "json", content: bytes(JSON.stringify(report, null, 2) + "\n") });
      for (const item of artifacts) {
        assertOutputText(item.content, item.extension);
        await writeFile2(join5(staging, prefix + "." + item.extension), item.content, {
          mode: 384,
          flag: "wx"
        });
      }
      await validate(false);
      for (const item of artifacts) {
        const filename = prefix + "." + item.extension;
        const destination = join5(output.path, filename);
        await exactPath(output.path, "directory");
        const staged = join5(staging, filename);
        try {
          await link(staged, destination);
        } catch (error) {
          const code = error.code;
          if (!["EPERM", "EOPNOTSUPP", "ENOTSUP", "EXDEV", "ENOSYS"].includes(code ?? "")) throw error;
          await copyFile(staged, destination, constants.COPYFILE_EXCL);
        }
        published.set(destination, { hash: sha(item.content), size: item.content.length });
        ensure(
          (await stableFile(destination, MANUSCRIPT_MAX, output.path)).hash === sha(item.content),
          "written_file_changed",
          "Retry in a locally writable output folder."
        );
      }
      await validate(false);
      this.store.tx(() => {
        ensure(
          this.audits.project(audit.project_id).current_audit === audit.id && this.store.one("SELECT 1 FROM approvals WHERE id=? AND state='valid'", approval.id) && this.audits.fingerprint(audit.id) === approval.fingerprint,
          "review_inputs_changed",
          "Rerun the audit and review the changed inputs."
        );
        this.store.run("UPDATE exports SET state='exported',manifest=? WHERE id=?", json(report), exportId);
        this.store.run("UPDATE audits SET state='exported',updated=? WHERE id=?", now(), audit.id);
      });
      return {
        export_id: exportId,
        approval_id: approval.id,
        state: "exported",
        files,
        report: prefix + ".json",
        warnings: warnings.length,
        exceptions: report.unresolved.length,
        visual_status: report.visual_status
      };
    } catch (error) {
      for (const [path, artifact] of published) {
        const current = await stableFile(path, artifact.size, output.path).catch(() => null);
        if (current?.hash === artifact.hash) await unlink(path).catch(() => {
        });
      }
      this.store.run("UPDATE exports SET state='failed',error=? WHERE id=?", failure(error).code, exportId);
      throw error;
    } finally {
      await rm2(staging, { recursive: true, force: true });
    }
  }
};

// src/local/demo.ts
import { constants as constants2 } from "node:fs";
import { copyFile as copyFile2, mkdir as mkdir2, mkdtemp as mkdtemp3, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join as join6 } from "node:path";
async function demo(assets2) {
  const practice = await realpath(join6(process.cwd(), "practice")).catch(() => null);
  ensure(
    practice,
    "practice_files_required",
    "Run the demo from the med-ref repository with the synthetic practice files."
  );
  const workspace = await realpath(await mkdtemp3(join6(tmpdir(), "med-ref-practice-")));
  for (const name of ["data", "manuscripts", "output", "library", "later", "records"])
    await mkdir2(join6(workspace, name), { mode: 448 });
  for (const name of ["student.docx", "student.md", "corrected.docx", "corrected.md"]) {
    const source2 = join6(practice, name);
    await stableFile(source2, 8 * 1024 * 1024, practice);
    await copyFile2(source2, join6(workspace, "manuscripts", name), constants2.COPYFILE_EXCL);
  }
  for (const name of ["A", "B", "D", "E", "E2"]) {
    const source2 = join6(practice, "library", name + ".pdf");
    await stableFile(source2, 8 * 1024 * 1024, practice);
    await copyFile2(source2, join6(workspace, "library", name + ".pdf"), constants2.COPYFILE_EXCL);
  }
  const later = join6(practice, "later", "C.pdf");
  await stableFile(later, 8 * 1024 * 1024, practice);
  await copyFile2(later, join6(workspace, "later", "C.pdf"), constants2.COPYFILE_EXCL);
  const chosen = "mock-records.json";
  for (const name of [chosen, "ISO 3950.md", "jos-example.json"]) {
    const source2 = join6(practice, name);
    await stableFile(source2, 8 * 1024 * 1024, practice);
    await copyFile2(source2, join6(workspace, "records", name), constants2.COPYFILE_EXCL);
  }
  const home = join6(workspace, "data");
  const engine2 = await Engine.open(assets2, { home, create: true });
  try {
    engine2.store.set("offline_only", true);
    engine2.localPolicy({ externalMetadata: false, publicFullText: false, modelEvidence: true });
    const outputGrant = await engine2.localGrant("output", join6(workspace, "output"));
    const libraryGrant = await engine2.localGrant("library", join6(workspace, "library"));
    const refs = await engine2.localGrant("references", join6(workspace, "records", chosen));
    const note = await engine2.localGrant("note", join6(workspace, "records", "ISO 3950.md"));
    const style = await engine2.localGrant("style", join6(workspace, "records", "jos-example.json"));
    await engine2.importReferences(refs);
    await engine2.importReferences(note);
    const prepared = await engine2.prepareStyle({ preset: "journal_of_oral_science_2026_06", grantId: style });
    const inputGrants = {};
    for (const filename of ["student.docx", "student.md", "corrected.docx", "corrected.md"]) {
      inputGrants[filename] = await engine2.localGrant("manuscript", join6(workspace, "manuscripts", filename));
    }
    const indexing = engine2.index.register(libraryGrant);
    const rootJob = await engine2.jobs.wait(indexing.job_id);
    ensure(rootJob.state === "complete", "practice_index_failed", "Run doctor for the practice library.");
    const scan2 = await engine2.scanManuscript(inputGrants["student.docx"]);
    const audit = engine2.audits.start(scan2.project_id, { styleId: prepared.style_id });
    const review = await engine2.jobs.wait(audit.job_id);
    ensure(review.state === "complete", "practice_audit_failed", "Run job_status for the practice audit.");
    return {
      MED_REF_HOME: home,
      library_id: engine2.store.about().library_id,
      root_id: indexing.root_id,
      output_id: outputGrant,
      style_id: prepared.style_id,
      project_id: scan2.project_id,
      audit_id: audit.audit_id,
      manuscript_grants: inputGrants,
      reference_input: chosen,
      next: "next_check",
      later_pdf: join6(workspace, "later", "C.pdf"),
      library_directory: join6(workspace, "library")
    };
  } finally {
    await engine2.close();
  }
}

// src/local/review-style.ts
var reviewStyle = `
:root {
  color-scheme: light;
  --teal: #006c61; --teal-dark: #0a544c; --navy: #163844;
  --ink: #24343b; --muted: #5b6f74; --paper: #fafbf9; --surface: #ffffff;
  --tint: #eef3f0; --tint-strong: #e7f0ee; --line: #c3d4d1; --line-soft: #dde7e4;
}

* { box-sizing: border-box; }

body {
  margin: 0; color: var(--ink); background: var(--paper);
  font: 16px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
}

.masthead {
  display: flex; align-items: baseline; gap: 0.75rem; flex-wrap: wrap;
  padding: 0.85rem 1.25rem; background: var(--navy); color: #f4f8f7; border-bottom: 3px solid var(--teal);
}
.masthead strong { font-size: 1.1rem; letter-spacing: 0.03em; }
.masthead span { margin-left: auto; font-size: 0.9rem; color: #a9c8c3; }

main { max-width: 64rem; margin: 0 auto; padding: 1.75rem 1.25rem 3.5rem; }

h1, h2, h3 { line-height: 1.25; color: var(--navy); }
h1 { font-size: 1.6rem; margin: 0.25rem 0 1.1rem; padding-bottom: 0.5rem; border-bottom: 1px solid var(--line-soft); }
h2 { font-size: 1.2rem; margin: 1.7rem 0 0.6rem; }
h3 { font-size: 1.05rem; margin: 1.2rem 0 0.5rem; }
p { margin: 0.55rem 0; }

p[role="status"] {
  margin: 1rem 0; padding: 0.6rem 0.85rem; background: var(--tint-strong);
  border-left: 4px solid var(--teal); border-radius: 0 0.4rem 0.4rem 0;
}

form, section, details { margin: 1rem 0; }

fieldset {
  margin: 1.4rem 0; padding: 1rem 1.1rem; background: var(--surface);
  border: 1px solid var(--line); border-radius: 0.5rem;
}
legend { padding: 0 0.45rem; font-size: 0.95rem; font-weight: 600; color: var(--navy); }

label { display: block; margin: 0.6rem 0; font-size: 0.95rem; color: #33474e; }
input[type="checkbox"] { width: auto; margin-right: 0.45rem; accent-color: var(--teal); }

input, select, button, textarea { font: inherit; max-width: 100%; }
input[type="text"], input[type="number"], select, textarea {
  padding: 0.5rem 0.65rem; color: inherit; background: var(--surface);
  border: 1px solid var(--line); border-radius: 0.4rem;
}
input[type="text"], select, textarea { width: 100%; }
textarea { resize: vertical; }
input:focus, select:focus, textarea:focus { border-color: var(--teal); }

button {
  margin: 0.35rem 0.4rem 0.35rem 0; padding: 0.55rem 1.05rem; font-weight: 600; line-height: 1.3;
  color: var(--navy); background: var(--surface); border: 1px solid var(--teal); border-radius: 0.45rem; cursor: pointer;
}
button:hover { background: var(--tint-strong); }
button[name="op"] { color: #ffffff; background: var(--teal); }
button[name="op"]:hover { background: var(--teal-dark); }
button[name="op"][value="finalize"] { background: var(--navy); }
button[name="op"][value="finalize"]:hover { background: #0f2830; }
form[action="/close"] button, form[action="/revoke"] button {
  color: var(--muted); background: transparent; border-color: var(--line);
}
form[action="/close"] button:hover, form[action="/revoke"] button:hover { background: var(--tint); color: var(--navy); }

a { color: var(--teal); }
a:hover { color: var(--navy); }

small { font-size: 0.8rem; color: var(--muted); }
code {
  padding: 0.1em 0.35em; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.85em; background: var(--tint); border-radius: 0.3em;
}
pre {
  margin: 0.8rem 0; padding: 0.8rem 0.9rem; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.85rem; background: var(--tint); border: 1px solid var(--line-soft); border-radius: 0.45rem;
  white-space: pre-wrap; overflow-wrap: anywhere;
}

ul { padding-left: 0; list-style: none; }
li { margin: 0.45rem 0; border-left: 2px solid var(--line); padding-left: 1rem; }
main > ul { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(min(22rem, 100%), 1fr)); }
main > ul > li { background: var(--surface); padding: 1rem; border: 1px solid var(--line-soft); border-radius: 0.4rem; }
main, fieldset, li, form, code, label, select, textarea { min-width: 0; overflow-wrap: anywhere; }
main, label, button, summary { word-break: keep-all; }
code { word-break: break-word; }
form[action="/grant"], form[action="/policy"] { background: var(--surface); padding: 1rem; border: 1px solid var(--line); border-radius: 0.5rem; }
form[action="/grant"] button, form[action="/policy"] button, form[action="/initialize"] button { background: var(--teal); color: #fff; }
form[action="/grant"] button:hover, form[action="/policy"] button:hover { background: var(--teal-dark); }
fieldset[data-issue="true"] { border-left: 4px solid #b46421; }
fieldset[data-issue="true"] > legend { color: #91440b; }
@media (min-width: 50rem) {
  form[action="/grant"] { display: grid; grid-template-columns: 14rem 1fr auto; gap: 1rem; align-items: end; }
  form[action="/grant"] button { margin-bottom: 0.6rem; }
}
li form { margin: 0.5rem 0 0; }

details {
  padding: 0.6rem 0.9rem; background: #f2f6f4;
  border: 1px solid var(--line-soft); border-radius: 0.5rem;
}
summary { font-weight: 600; color: var(--navy); cursor: pointer; }
summary:hover { color: var(--teal); }

a:focus-visible, button:focus-visible, select:focus-visible, summary:focus-visible,
input:focus-visible, textarea:focus-visible { outline: 3px solid var(--teal); outline-offset: 2px; }

::selection { background: #cde5e1; }

@media (max-width: 40rem) {
  main { padding: 1.25rem 1rem 3rem; }
  .masthead { padding: 0.7rem 1rem; }
  h1 { font-size: 1.35rem; }
  fieldset { padding: 0.85rem; }
  pre, code { font-size: 0.8rem; }
}
`;

// src/local/review-ui.ts
import { execFile as execFile3 } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { join as join7 } from "node:path";
var TOKEN_LIFETIME = 10 * 60 * 1e3;
var roles = ["library", "manuscript", "output", "style", "references", "note"];
var label = {
  library: "PDF \uD3F4\uB354",
  manuscript: "\uC6D0\uACE0 \uD30C\uC77C",
  output: "\uCD9C\uB825 \uD3F4\uB354",
  style: "\uD22C\uACE0\uADDC\uC815 \uBC0F \uC5F0\uAD6C\uC2E4 \uAE30\uC900",
  references: "\uC11C\uC9C0 \uD30C\uC77C",
  note: "\uBB38\uD5CC \uB178\uD2B8"
};
var actions = ["approve", "exception", "exclude", "hold", "revise"];
var secret = () => randomBytes(24).toString("base64url");
var html = (item) => clean(String(item ?? "")).replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;").replace(/"/gu, "&quot;").replace(/'/gu, "&#39;");
var same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
var input = (name, value) => '<input type="hidden" name="' + html(name) + '" value="' + html(value) + '">';
var labels = {
  approve: "\uC2B9\uC778",
  exception: "\uC0AC\uC720\uB97C \uAE30\uB85D\uD558\uACE0 \uC608\uC678 \uC2B9\uC778",
  exclude: "\uC81C\uC678",
  hold: "\uBCF4\uB958",
  revise: "\uC218\uC815 \uC694\uCCAD",
  supports: "\uC9C0\uC9C0",
  partial: "\uBD80\uBD84 \uC9C0\uC9C0",
  contradicts: "\uC0C1\uCDA9",
  not_found: "\uADFC\uAC70 \uBBF8\uBC1C\uACAC",
  uncertain: "\uD310\uB2E8 \uC720\uBCF4",
  other: "\uAE30\uD0C0",
  abstract: "\uCD08\uB85D",
  methods: "\uBC29\uBC95",
  results: "\uACB0\uACFC",
  discussion: "\uB17C\uC758",
  table_figure: "\uD45C \uB610\uB294 \uADF8\uB9BC",
  full_text: "\uC6D0\uBB38 \uD655\uBCF4",
  full_text_missing: "\uC6D0\uBB38 \uBBF8\uD655\uBCF4",
  bibliography_only: "\uC11C\uC9C0\uB9CC \uD655\uC778",
  abstract_only: "\uCD08\uB85D\uB9CC \uD655\uBCF4",
  ambiguous_pdf: "PDF \uD310\uBCF8 \uC120\uD0DD \uD544\uC694",
  retracted_version: "\uCCA0\uD68C\uB41C \uD310\uBCF8",
  new_claim: "\uC0C8 \uC8FC\uC7A5",
  protected_location: "\uBCF4\uD638\uB41C \uC704\uCE58",
  causal_overstatement: "\uC778\uACFC\uAD00\uACC4 \uACFC\uC7A5",
  needs_review: "\uAC80\uD1A0 \uB300\uAE30",
  approved: "\uC2B9\uC778 \uC644\uB8CC",
  exported: "\uB0B4\uBCF4\uB0B4\uAE30 \uC644\uB8CC",
  claim_and_evidence_unchanged: "\uC8FC\uC7A5\uACFC \uADFC\uAC70 \uC720\uC9C0",
  full_text_availability_changed: "\uC6D0\uBB38 \uD655\uBCF4 \uC0C1\uD0DC \uBCC0\uACBD",
  publication_status_unchecked: "\uCD9C\uD310 \uC0C1\uD0DC \uC678\uBD80 \uBBF8\uC870\uD68C",
  index_incomplete: "\uC0C9\uC778 \uBBF8\uC644\uB8CC",
  visual_check: "\uC6D0\uBB38\uACFC \uB208\uC73C\uB85C \uB300\uC870 \uD544\uC694",
  empty_or_image: "\uBE48 \uCABD \uB610\uB294 \uC774\uBBF8\uC9C0",
  text: "\uD14D\uC2A4\uD2B8"
};
var describe = (item) => labels[item] ?? item.replaceAll("_", " ");
var options = (items) => items.map((item) => '<option value="' + html(item) + '">' + html(describe(item)) + "</option>").join("");
var button = (text2) => '<button type="submit">' + html(text2) + "</button>";
var form = (target, csrf, fields) => '<form method="post" action="' + target + '">' + input("csrf", csrf) + fields + "</form>";
function safeHeaders(response, referrerPolicy = "same-origin") {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Referrer-Policy", referrerPolicy);
  response.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
  );
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
}
function send(response, status, title, body2) {
  safeHeaders(response);
  response.writeHead(status, { "Content-Type": "text/html; charset=utf-8" });
  response.end(
    '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + html(title) + " | med-ref</title><style>" + reviewStyle + '</style><header class="masthead"><strong>med-ref</strong><span>\uB85C\uCEEC \uAC80\uD1A0 / 10\uBD84 \uD6C4 \uB9CC\uB8CC</span></header><main><h1>' + html(title) + "</h1>" + body2 + "</main></html>"
  );
}
function banner(text2) {
  return text2 ? '<p role="status">' + html(text2) + "</p>" : "";
}
function launchBrowser(url2) {
  return new Promise((resolve, reject) => {
    const files = {
      darwin: ["/usr/bin/open", [url2]],
      win32: [join7(process.env.SystemRoot || "C:\\Windows", "explorer.exe"), [url2]],
      linux: ["/usr/bin/xdg-open", [url2]]
    };
    const spec = files[process.platform];
    if (!spec) {
      reject(new Error("browser_unavailable"));
      return;
    }
    execFile3(spec[0], spec[1], { windowsHide: true, timeout: 15e3 }, (error) => {
      if (error && !(process.platform === "win32" && error.code === 1)) reject(error);
      else resolve();
    });
  });
}
async function body(request2) {
  ensure(
    request2.headers["content-type"]?.split(";")[0] === "application/x-www-form-urlencoded",
    "invalid_form",
    "Submit the local review form."
  );
  const chunks = [];
  let size2 = 0;
  for await (const chunk of request2) {
    size2 += chunk.length;
    ensure(size2 <= 2 * 1024 * 1024, "form_limit", "Save a smaller set of review decisions.");
    chunks.push(Buffer.from(chunk));
  }
  return new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
}
var text = (data, key3) => data.get(key3)?.trim() ?? "";
var integer = (data, key3, fallback, max2) => {
  const raw = data.get(key3);
  if (raw === null || raw === "") return fallback;
  const value = Number(raw);
  ensure(
    Number.isInteger(value) && value >= 0 && value <= max2,
    "invalid_number",
    "Enter a valid page number or offset."
  );
  return value;
};
var LocalUI = class {
  constructor(getEngine2, openBrowser = launchBrowser) {
    this.getEngine = getEngine2;
    this.openBrowser = openBrowser;
  }
  getEngine;
  openBrowser;
  sessions = /* @__PURE__ */ new Map();
  async open(mode) {
    ensure(this.sessions.size < 8, "too_many_local_windows", "Close an existing med-ref window and retry.");
    if (mode.kind === "review") (await this.getEngine()).audits.audit(mode.auditId);
    const sessionId = id();
    const bootstrap = secret(), cookie = secret(), csrf = secret();
    const cookieName = "medref_" + sessionId.replaceAll("-", "");
    let used = false;
    let origin = "";
    const close = () => {
      const session = this.sessions.get(sessionId);
      if (session) clearTimeout(session.timer);
      this.sessions.delete(sessionId);
      server.close();
      server.closeIdleConnections();
    };
    const server = createServer(
      { requestTimeout: 15e3, headersTimeout: 6e3, maxHeaderSize: 16e3 },
      (request2, response) => {
        void this.route(request2, response, mode, {
          origin,
          cookieName,
          cookie,
          csrf,
          bootstrap,
          redeem: () => {
            if (used) return false;
            used = true;
            return true;
          },
          close
        }).catch((error) => {
          if (!response.headersSent) {
            const issue = failure(error);
            send(
              response,
              400,
              "\uC694\uCCAD\uC744 \uCC98\uB9AC\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4",
              banner(issue.code.replaceAll("_", " ") + ". " + issue.recovery) + '<p><a href="/">\uC774\uC804 \uD654\uBA74\uC73C\uB85C \uB3CC\uC544\uAC00\uAE30</a></p>'
            );
          } else response.end();
        });
      }
    );
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const address = server.address();
    ensure(address && typeof address !== "string", "local_window_failed", "Retry the local review window.");
    origin = "http://127.0.0.1:" + address.port;
    const timer = setTimeout(close, TOKEN_LIFETIME);
    timer.unref();
    this.sessions.set(sessionId, { server, timer });
    try {
      await this.openBrowser(origin + "/open/" + bootstrap);
    } catch {
      close();
      ensure(false, "local_browser_unavailable", "Open setup from a desktop session with a default browser.");
    }
    return {
      session_id: sessionId,
      expires_in_seconds: TOKEN_LIFETIME / 1e3,
      state: "local_window_open",
      next: mode.kind === "review" ? "get_review_status" : "setup_status"
    };
  }
  async close() {
    const sessions = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.all(
      sessions.map(({ server, timer }) => {
        clearTimeout(timer);
        return new Promise((resolve) => {
          server.close(() => resolve());
          server.closeAllConnections();
        });
      })
    );
  }
  async route(request2, response, mode, session) {
    const endpoint = new URL(session.origin);
    ensure(
      request2.socket.remoteAddress === "127.0.0.1" && request2.headers.host === endpoint.host && !request2.headers["x-forwarded-host"] && !request2.headers.forwarded,
      "invalid_local_origin",
      "Open the window started by med-ref."
    );
    const target = new URL(request2.url ?? "/", session.origin);
    ensure(target.origin === session.origin, "invalid_local_origin", "Open the window started by med-ref.");
    if (request2.method === "GET" && target.pathname.startsWith("/open/")) {
      ensure(
        same(target.pathname.slice(6), session.bootstrap) && session.redeem(),
        "invalid_local_session",
        "Open a fresh window from med-ref."
      );
      safeHeaders(response, "no-referrer");
      response.setHeader(
        "Set-Cookie",
        session.cookieName + "=" + session.cookie + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" + TOKEN_LIFETIME / 1e3
      );
      response.writeHead(303, { Location: "/" }).end();
      return;
    }
    const cookies = (request2.headers.cookie ?? "").split(/;\s*/u);
    ensure(
      cookies.some((item) => same(item, session.cookieName + "=" + session.cookie)),
      "invalid_local_session",
      "Open a fresh window from med-ref."
    );
    const csrf = session.csrf;
    if (request2.method === "GET") {
      if (mode.kind === "setup") {
        if (target.pathname === "/style") {
          const engine3 = await this.getEngine();
          const grant = engine3.store.grant(text(target.searchParams, "grant"), "style");
          const file = await import("./lib/files-2DWUJ3TV.mjs").then(
            (module) => module.stableFile(grant.path, 12 * 1024 * 1024)
          );
          const page2 = integer(target.searchParams, "page", 1, 2e4);
          const isPdf = grant.path.toLowerCase().endsWith(".pdf");
          const pdf = isPdf ? await engine3.extractor.extract(file.bytes) : null;
          const displayed = pdf?.pages[page2 - 1]?.raw ?? (isPdf ? "" : file.bytes.toString("utf8"));
          send(
            response,
            200,
            "\uD22C\uACE0\uADDC\uC815 \uBC0F \uC5F0\uAD6C\uC2E4 \uAE30\uC900",
            "<pre>" + html(limit(displayed, 18e3)) + '</pre><p><a href="/">\uC124\uC815\uC73C\uB85C \uB3CC\uC544\uAC00\uAE30</a></p>'
          );
          return;
        }
        await this.setup(response, csrf);
      } else if (mode.kind === "link") {
        await this.links(response, csrf, mode, target.searchParams);
      } else if (target.pathname === "/context") {
        await this.context(response, mode.auditId, target.searchParams);
      } else {
        await this.report(response, csrf, mode.auditId, integer(target.searchParams, "offset", 0, 1e5));
      }
      return;
    }
    ensure(
      request2.method === "POST" && request2.headers.origin === session.origin && (!request2.headers["sec-fetch-site"] || request2.headers["sec-fetch-site"] === "same-origin"),
      "invalid_local_origin",
      "Submit the form in the local review window."
    );
    const data = await body(request2);
    ensure(same(text(data, "csrf"), csrf), "invalid_local_session", "Reload the local review window.");
    if (target.pathname === "/close") {
      safeHeaders(response);
      response.setHeader(
        "Set-Cookie",
        session.cookieName + "=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"
      );
      send(response, 200, "\uD654\uBA74\uC744 \uB2EB\uC558\uC2B5\uB2C8\uB2E4", "<p>\uB370\uC2A4\uD06C\uD1B1 \uC571\uC73C\uB85C \uB3CC\uC544\uAC00\uC138\uC694.</p>");
      response.once("finish", session.close);
      setImmediate(session.close);
      return;
    }
    if (mode.kind === "setup") {
      if (target.pathname === "/initialize") {
        await this.getEngine(true);
        await this.setup(response, csrf, "\uACF5\uC6A9 \uBCF4\uAD00\uD568\uC744 \uB9CC\uB4E4\uC5C8\uC2B5\uB2C8\uB2E4.");
        return;
      }
      const engine3 = await this.getEngine();
      const role = text(data, "role");
      let message = "";
      if (target.pathname === "/grant") {
        ensure(roles.includes(role), "invalid_role", "Choose a supported file or folder role.");
        const grantId = await engine3.localGrant(role, text(data, "path"));
        message = label[role] + " \uC811\uADFC\uC744 \uD5C8\uC6A9\uD588\uC2B5\uB2C8\uB2E4. ID " + grantId;
      } else if (target.pathname === "/policy") {
        engine3.localPolicy({
          externalMetadata: data.has("externalMetadata"),
          publicFullText: data.has("publicFullText"),
          modelEvidence: data.has("modelEvidence")
        });
        message = "\uC804\uC1A1 \uC124\uC815\uC744 \uC800\uC7A5\uD588\uC2B5\uB2C8\uB2E4.";
      } else if (target.pathname === "/revoke") {
        engine3.localRevoke(text(data, "grant"));
        message = "\uC811\uADFC \uAD8C\uD55C\uC744 \uD574\uC81C\uD588\uC2B5\uB2C8\uB2E4. \uC6D0\uBCF8\uACFC \uB85C\uCEEC \uCE90\uC2DC, \uAC80\uD1A0 \uC774\uB825\uC740 \uB0A8\uC544 \uC788\uC2B5\uB2C8\uB2E4.";
      } else if (target.pathname === "/backup") {
        await engine3.store.snapshot();
        message = "\uACF5\uC6A9 \uB370\uC774\uD130 \uD3F4\uB354\uC758 backups\uC5D0 \uBC31\uC5C5\uC744 \uB9CC\uB4E4\uC5C8\uC2B5\uB2C8\uB2E4.";
      } else if (target.pathname === "/metadata") {
        engine3.localMetadata(JSON.parse(text(data, "record")), text(data, "reason"));
        message = "\uBCF4\uAD00\uD568\uC5D0 \uC11C\uC9C0\uB97C \uCD94\uAC00\uD588\uC2B5\uB2C8\uB2E4.";
      } else ensure(false, "unknown_action", "Return to the setup window.");
      await this.setup(response, csrf, message);
      return;
    }
    if (mode.kind === "link") {
      ensure(target.pathname === "/link", "unknown_action", "Return to the link window.");
      const engine3 = await this.getEngine();
      engine3.localLink(
        text(data, "version"),
        text(data, "hash"),
        integer(data, "first", 1, 2e4),
        integer(data, "last", 1, 2e4)
      );
      await this.links(response, csrf, mode, new URLSearchParams(), "\uD310\uBCF8\uACFC \uC5F0\uACB0\uB41C \uCABD \uBC94\uC704\uB97C \uC800\uC7A5\uD588\uC2B5\uB2C8\uB2E4.");
      return;
    }
    const engine2 = await this.getEngine();
    const audit = engine2.audits.audit(mode.auditId);
    if (target.pathname === "/edition") {
      const citation = text(data, "citation");
      ensure(
        engine2.audits.cite(citation).audit_id === audit.id,
        "invalid_citation",
        "Choose an edition from this audit."
      );
      engine2.audits.selectVersion(citation, text(data, "version"));
      send(
        response,
        200,
        "\uD310\uBCF8\uC744 \uC120\uD0DD\uD588\uC2B5\uB2C8\uB2E4",
        "<p>\uC120\uD0DD\uC744 \uC801\uC6A9\uD558\uB824\uBA74 \uB300\uC870\uB97C \uB2E4\uC2DC \uC2DC\uC791\uD558\uC138\uC694.</p>" + form("/close", csrf, button("\uB2EB\uAE30"))
      );
      return;
    }
    ensure(target.pathname === "/review", "unknown_action", "Return to the review window.");
    const actor = text(data, "actor");
    ensure(
      actor.length > 0 && actor.length <= 120,
      "reviewer_required",
      "Enter your name or reviewer identifier."
    );
    const inputs = [];
    for (const row of engine2.audits.citations(audit.id)) {
      const action = text(data, "action-" + row.id);
      if (!action) continue;
      ensure(
        actions.includes(action),
        "invalid_review_selection",
        "Choose a decision from the listed actions."
      );
      const reason = text(data, "reason-" + row.id);
      ensure(reason.length <= 1500, "review_reason_limit", "Keep the reason under 1500 characters.");
      const status = text(data, "assessment-" + row.id);
      const quote = text(data, "quote-" + row.id);
      const assessment = status ? assessmentSchema.parse({
        status,
        reason: reason || "\uB85C\uCEEC \uD654\uBA74\uC5D0\uC11C \uD655\uC778\uD588\uC2B5\uB2C8\uB2E4.",
        evidence: quote ? [
          {
            quote,
            page: integer(data, "page-" + row.id, 0, 2e4),
            start: data.get("start-" + row.id) ? integer(data, "start-" + row.id, 0, 35e4) : void 0,
            section: text(data, "section-" + row.id) || "other"
          }
        ] : []
      }) : void 0;
      inputs.push({ citationId: row.id, action, reason, assessment });
    }
    const finalized = text(data, "op") === "finalize";
    const result = await engine2.audits.review(
      audit.id,
      text(data, "fingerprint"),
      actor,
      inputs,
      finalized,
      data.has("acknowledge")
    );
    if (result.state === "approved") {
      send(
        response,
        200,
        "\uB0B4\uBCF4\uB0B4\uAE30\uB97C \uC2B9\uC778\uD588\uC2B5\uB2C8\uB2E4",
        "<p>\uC9C0\uAE08 \uD655\uC778\uD55C \uC6D0\uACE0\uC640 \uC778\uC6A9, \uADFC\uAC70, \uC801\uC6A9 \uADDC\uCE59\uC5D0 \uD55C\uD574 \uC720\uD6A8\uD569\uB2C8\uB2E4.</p>" + form("/close", csrf, button("\uD655\uC778 \uD654\uBA74 \uB2EB\uAE30"))
      );
    } else
      await this.report(
        response,
        csrf,
        audit.id,
        integer(data, "offset", 0, 1e5),
        "\uAC80\uD1A0 \uB0B4\uC6A9\uC744 \uC800\uC7A5\uD588\uC2B5\uB2C8\uB2E4."
      );
  }
  async setup(response, csrf, message) {
    const engine2 = await this.getEngine().catch(() => null);
    if (!engine2) {
      send(
        response,
        200,
        "\uACF5\uC6A9 \uBCF4\uAD00\uD568 \uC124\uC815",
        "<p>\uB450 \uC571\uC5D0\uC11C \uAC19\uC740 \uD3F4\uB354\uB97C \uC4F0\uB294\uC9C0 \uD655\uC778\uD558\uC138\uC694. \uC774\uBBF8 \uBCF4\uAD00\uD568\uC774 \uC788\uB2E4\uBA74 \uC0C8\uB85C \uB9CC\uB4E4\uC9C0 \uB9D0\uACE0 MED_REF_HOME\uC5D0 \uAE30\uC874 \uB370\uC774\uD130 \uD3F4\uB354\uB97C \uC9C0\uC815\uD558\uC138\uC694.</p><pre>" + html(defaultHome()) + "</pre>" + form("/initialize", csrf, button("\uC774 \uD3F4\uB354\uC5D0 \uACF5\uC6A9 \uBCF4\uAD00\uD568 \uB9CC\uB4E4\uAE30")) + form("/close", csrf, button("\uB2EB\uAE30"))
      );
      return;
    }
    const policy = engine2.policy();
    const grants = engine2.store.all(
      "SELECT *,ROW_NUMBER() OVER (PARTITION BY role ORDER BY created,id) ordinal FROM grants WHERE active=1 ORDER BY created,id LIMIT 200"
    );
    const offline = engine2.offlineOnly();
    const checkbox = (name, description, checked) => '<label><input type="checkbox" name="' + name + '"' + (checked ? " checked" : "") + (offline && name !== "modelEvidence" ? " disabled" : "") + "> " + html(description) + "</label>";
    const selected = grants.map(
      (grant) => "<li><strong>" + html(label[grant.role]) + " " + grant.ordinal + "</strong><br><code>" + html(grant.path) + "</code><br><small>" + html(grant.id) + "</small>" + (grant.role === "style" ? ' <a href="/style?grant=' + html(grant.id) + '">\uADDC\uC815 \uC77D\uAE30</a>' : "") + form("/revoke", csrf, input("grant", grant.id) + button("\uAD8C\uD55C \uD574\uC81C")) + "</li>"
    ).join("");
    send(
      response,
      200,
      "\uBCF4\uAD00\uD568 \uC124\uC815",
      banner(message) + "<p>\uACF5\uC6A9 \uBCF4\uAD00\uD568 ID " + html(engine2.store.about().library_id) + "</p><h2>\uD30C\uC77C \uBC0F \uD3F4\uB354 \uC811\uADFC \uAD8C\uD55C</h2><p>\uD55C \uBC88\uC5D0 \uD55C \uACBD\uB85C\uC529 \uCD94\uAC00\uD558\uC138\uC694. \uAD8C\uD55C\uC744 \uD574\uC81C\uD558\uBA74 \uC6D0\uBCF8\uACFC \uB85C\uCEEC \uC0C9\uC778, \uAC80\uD1A0 \uC774\uB825\uC740 \uADF8\uB300\uB85C \uC720\uC9C0\uB429\uB2C8\uB2E4.</p>" + form(
        "/grant",
        csrf,
        '<label>\uC6A9\uB3C4 <select name="role">' + roles.map((role) => '<option value="' + role + '">' + html(label[role]) + "</option>").join("") + '</select></label><label>\uD30C\uC77C \uB610\uB294 \uD3F4\uB354\uC758 \uC808\uB300 \uACBD\uB85C <input name="path" type="text" placeholder="\uCEF4\uD4E8\uD130\uC5D0\uC11C \uACBD\uB85C\uB97C \uBCF5\uC0AC\uD55C \uB4A4 \uC5EC\uAE30\uC5D0 \uBD99\uC5EC \uB123\uC73C\uC138\uC694" required maxlength="3000" autocomplete="off"></label>' + button("\uC811\uADFC \uD5C8\uC6A9")
      ) + "<ul>" + selected + "</ul><h2>\uC678\uBD80 \uC804\uC1A1 \uC124\uC815</h2><p><strong>\uC774 \uBCF4\uAD00\uD568\uC744 \uC0AC\uC6A9\uD558\uB294 \uB450 \uC571\uACFC \uBAA8\uB4E0 \uD504\uB85C\uC81D\uD2B8\uC5D0 \uC801\uC6A9\uB429\uB2C8\uB2E4.</strong> \uD55C \uD504\uB85C\uC81D\uD2B8\uB9CC \uACF5\uC720\uD558\uB824\uBA74 \uBCC4\uB3C4 \uBCF4\uAD00\uD568\uC744 \uC0AC\uC6A9\uD558\uC138\uC694.</p>" + (offline ? "<p>\uC2E4\uC2B5 \uBCF4\uAD00\uD568\uC740 \uC678\uBD80 \uC11C\uC9C0 \uC870\uD68C\uC640 \uACF5\uAC1C \uC6D0\uBB38 \uC218\uC9D1\uC744 \uC0AC\uC6A9\uD558\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.</p>" : "") + form(
        "/policy",
        csrf,
        checkbox(
          "externalMetadata",
          "\uC11C\uC9C0\uC640 \uCD9C\uD310 \uC0C1\uD0DC\uB97C \uC870\uD68C\uD560 \uB54C \uC2DD\uBCC4\uC790\uC640 \uAC80\uC0C9\uC5B4\uB97C \uBB38\uD5CC \uC11C\uBE44\uC2A4\uC5D0 \uBCF4\uB0C5\uB2C8\uB2E4.",
          policy.externalMetadata
        ) + checkbox(
          "publicFullText",
          "\uBCF4\uC720\uD558\uC9C0 \uC54A\uC740 PDF\uB97C \uCC3E\uC744 \uB54C \uC2DD\uBCC4\uC790\uB85C \uACF5\uAC1C \uC6D0\uBB38\uC744 \uC694\uCCAD\uD569\uB2C8\uB2E4.",
          policy.publicFullText
        ) + checkbox(
          "modelEvidence",
          "\uB370\uC2A4\uD06C\uD1B1 \uB300\uD654\uC5D0 \uC11C\uC9C0, \uC6D0\uACE0 \uC77C\uBD80\uC640 PDF \uADFC\uAC70 \uAD6C\uC808\uC744 \uC804\uB2EC\uD569\uB2C8\uB2E4.",
          policy.modelEvidence
        ) + button("\uC804\uC1A1 \uC124\uC815 \uC800\uC7A5")
      ) + "<details><summary>\uC11C\uC9C0 \uC9C1\uC811 \uC785\uB825</summary>" + form(
        "/metadata",
        csrf,
        '<label>\uC11C\uC9C0 \uB808\uCF54\uB4DC JSON<textarea name="record" rows="7" required></textarea></label><label>\uCD9C\uCC98 \uB610\uB294 \uCC44\uD0DD \uC0AC\uC720 <input name="reason" type="text" required></label>' + button("\uC11C\uC9C0 \uC800\uC7A5")
      ) + "</details>" + form("/backup", csrf, button("\uB370\uC774\uD130\uBCA0\uC774\uC2A4 \uBC31\uC5C5")) + form("/close", csrf, button("\uB2EB\uAE30"))
    );
  }
  async links(response, csrf, mode, params, message) {
    const engine2 = await this.getEngine();
    const offset = integer(params, "offset", 0, 1e5);
    const files = engine2.index.localFiles(offset, 30);
    const choices = files.map((file) => {
      const path = engine2.index.paths(file.hash)[0];
      return '<option value="' + file.hash + '"' + (mode.hash === file.hash ? " selected" : "") + ">" + html((path ? path.name : "PDF") + " (" + file.page_count + "\uCABD, " + file.status + ")") + "</option>";
    }).join("");
    const version = mode.versionId ? engine2.catalog.version(mode.versionId) : null;
    const next = files.length === 30 ? '<p><a href="/?offset=' + (offset + 30) + '">\uB2E4\uC74C PDF \uBAA9\uB85D</a></p>' : "";
    send(
      response,
      200,
      "\uD310\uBCF8\uACFC PDF \uC5F0\uACB0",
      banner(message) + form(
        "/link",
        csrf,
        '<label>\uD310\uBCF8 ID <input type="text" name="version" required value="' + html(version?.id ?? "") + '"></label>' + (version ? "<p>" + html(version.bib.title) + "</p>" : "") + '<label>PDF <select name="hash" required>' + choices + '</select></label><label>PDF \uC2DC\uC791 \uCABD <input type="number" name="first" value="1" min="1" required></label><label>PDF \uB9C8\uC9C0\uB9C9 \uCABD <input type="number" name="last" min="1" required></label>' + button("\uD310\uBCF8\uACFC \uBC94\uC704 \uD655\uC815")
      ) + next + form("/close", csrf, button("\uB2EB\uAE30"))
    );
  }
  async report(response, csrf, auditId, offset, message) {
    const engine2 = await this.getEngine();
    const view = engine2.audits.view(auditId, offset, 24, true);
    const fp = engine2.audits.fingerprint(auditId);
    const candidateLabel = (versionId) => {
      const version = engine2.catalog.version(versionId);
      const notes = engine2.catalog.records(versionId).filter((record) => record.source === "note");
      const notePaths = notes.flatMap((record) => {
        const grant = engine2.store.one(
          "SELECT path FROM grants WHERE role='note' AND id=? AND active=1",
          record.key
        );
        return grant ? [grant.path] : [];
      });
      return html([version.bib.title, ...notePaths, versionId].join(" / "));
    };
    const rows = view.checks.map((item) => {
      const row = item.citation_id;
      const findings = item.assessment?.quotes.map((span) => "<li>PDF " + span.page + "\uCABD <code>" + html(span.quote) + "</code></li>").join("") ?? "";
      const relations = item.relation_graph?.flatMap(
        (node) => node.events.map(
          (event) => event.kind.replaceAll("_", " ") + " " + (event.related?.value ?? "") + (event.detail ? " (" + event.detail + ")" : "")
        )
      ).join("\n") ?? "";
      const context = item.first_page ? '<p><a target="_blank" rel="noopener noreferrer" href="/context?citation=' + row + "&amp;page=" + item.first_page + '">\uC0C9\uC778\uD55C \uC6D0\uBB38 \uBCF4\uAE30</a></p>' : "";
      const edition = item.candidate_versions.length > 1 ? form(
        "/edition",
        csrf,
        input("citation", row) + "<label>\uC778\uC6A9 \uC704\uCE58 " + item.position + '\uC758 \uD310\uBCF8 <select name="version">' + item.candidate_versions.map(
          (candidate) => '<option value="' + candidate + '">' + candidateLabel(candidate) + "</option>"
        ).join("") + "</select></label>" + button("\uD310\uBCF8 \uC120\uD0DD \uD6C4 \uB2E4\uC2DC \uB300\uC870")
      ) : "";
      return {
        main: '<fieldset data-issue="' + Boolean(item.issue) + '"><legend>\uC778\uC6A9 \uC704\uCE58 ' + item.position + ", \uC8FC\uC7A5 " + item.claim_index + ", \uBB38\uD5CC " + item.reference_index + "</legend><p><strong>" + html(item.claim) + "</strong> " + html(item.original) + "</p><p>" + html(item.bibliographic_fields?.title) + " " + html(item.bibliographic_fields?.authors.join(", ")) + " " + html(item.bibliographic_fields?.year) + "</p><p>" + html(
          [.../* @__PURE__ */ new Set([item.availability, item.recheck_reason, item.issue, ...item.lookup])].filter((key3) => !!key3).map(describe).join(", ")
        ) + "</p>" + (relations ? "<pre>" + html(relations) + "</pre>" : "") + (findings ? "<ul>" + findings + "</ul>" : "") + context + (item.assessment ? "<p>" + html(describe(item.assessment.status) + " " + (item.assessment.reason ?? "")) + "</p>" : "") + (item.decision ? "<p>\uC800\uC7A5\uD55C \uACB0\uC815 " + html(
          describe(item.decision.action) + (item.decision.carried ? " (\uC774\uC804 \uAC80\uD1A0 \uC720\uC9C0)" : "") + (item.decision.reason ? " " + item.decision.reason : "")
        ) + "</p>" : "") + "<details><summary>\uD310\uBCF8 \uBC0F \uC11C\uC9C0 \uB300\uC870 \uB0B4\uC5ED</summary><p>" + html(item.edition) + " / " + html(item.version_id) + "</p><p>" + html(
          item.bibliographic_fields?.identifiers.map((ref) => ref.type.toUpperCase() + " " + ref.value).join(", ")
        ) + "</p><p>" + html(
          item.bibliographic_fields?.sources.map(
            (record) => record.source + " (" + new Date(record.retrieved).toISOString().slice(0, 10) + ")" + (record.differences.length ? " \uB2E4\uB978 \uD544\uB4DC " + record.differences.join(", ") : "")
          ).join(" / ")
        ) + "</p><p>PDF SHA-256 <code>" + html(item.blob_hash ?? "\uBBF8\uD655\uBCF4") + "</code></p><p>" + html(item.context) + '</p></details><label>\uC5F0\uAD6C\uC790 \uACB0\uC815 <select name="action-' + row + '"><option value="">\uACB0\uC815 \uC720\uC9C0</option>' + options(actions) + '</select></label><label>\uD310\uB2E8 \uADFC\uAC70\uC640 \uC0AC\uC720 <textarea name="reason-' + row + '" maxlength="1500" rows="2"></textarea></label><details><summary>\uC6D0\uBB38 \uB300\uC870 \uACB0\uACFC \uC9C1\uC811 \uC785\uB825</summary><label>\uC758\uBBF8 \uD310\uC815 <select name="assessment-' + row + '"><option value="">\uAE30\uC874 \uADFC\uAC70 \uC720\uC9C0</option>' + options(statuses) + '</select></label><label>PDF \uBB3C\uB9AC \uCABD <input type="number" name="page-' + row + '" min="1"></label><label>\uBC1C\uCDCC \uC2DC\uC791 \uC704\uCE58 <input type="number" name="start-' + row + '" min="0"></label><label>\uD574\uB2F9 \uCABD\uC758 \uCD94\uCD9C\uBB38\uACFC \uC77C\uCE58\uD558\uB294 \uAD6C\uC808 <textarea name="quote-' + row + '" maxlength="1200" rows="3"></textarea></label><label>\uB17C\uBB38 \uB0B4 \uC704\uCE58 <select name="section-' + row + '">' + options(["other", "abstract", "methods", "results", "discussion", "table_figure"]) + "</select></label></details></fieldset>",
        edition
      };
    });
    const prev = offset > 0 ? '<a href="/?offset=' + Math.max(0, offset - 24) + '">\uC774\uC804 \uC778\uC6A9</a> ' : "";
    const next = view.next_cursor !== null ? '<a href="/?offset=' + view.next_cursor + '">\uB2E4\uC74C \uC778\uC6A9</a>' : "";
    const draft = engine2.localDraft(auditId);
    send(
      response,
      200,
      "\uC6D0\uACE0 \uC778\uC6A9 \uD655\uC778\uD45C",
      banner(message) + "<p>" + html(describe(view.state)) + " | " + view.citations + "\uAC74\uC758 \uC8FC\uC7A5\uACFC \uC778\uC6A9</p><p>" + html(view.diagnostics.join(", ").replaceAll("_", " ")) + "</p><p>\uC6D0\uBB38\uC740 \uC0C8 \uD0ED\uC5D0\uC11C \uC5F4\uB9BD\uB2C8\uB2E4. \uB2E4\uC74C \uD654\uBA74\uC73C\uB85C \uC774\uB3D9\uD558\uAE30 \uC804\uC5D0 \uACB0\uC815\uC744 \uC800\uC7A5\uD558\uC138\uC694. \uB0B4\uBCF4\uB0B4\uAE30 \uC2B9\uC778\uC740 \uBAA8\uB4E0 \uC704\uCE58\uB97C \uD655\uC778\uD55C \uB4A4\uC5D0\uB9CC \uC9C4\uD589\uD558\uC138\uC694.</p><details><summary>\uCC38\uACE0\uBB38\uD5CC \uBBF8\uB9AC\uBCF4\uAE30</summary><p>" + html(draft.rules) + " / " + view.distinct_cited_works + "\uAC1C \uBB38\uD5CC</p><pre>" + html(draft.bibliography.join("\n")) + "</pre></details>" + rows.map((row) => row.edition).join("") + form(
        "/review",
        csrf,
        input("fingerprint", fp) + input("offset", String(offset)) + '<label>\uD655\uC778\uD55C \uC5F0\uAD6C\uC790 \uC774\uB984 \uB610\uB294 ID <input type="text" name="actor" required maxlength="120"></label>' + rows.map((row) => row.main).join("") + '<button name="op" value="save">\uACB0\uC815 \uC800\uC7A5</button><label><input type="checkbox" name="acknowledge"> \uC774 \uD310\uBCF8\uC758 \uC778\uC6A9\uACFC \uC608\uC678 \uC0AC\uC720, \uCD9C\uD310 \uC0C1\uD0DC\uC758 \uD655\uC778 \uBC94\uC704\uB97C \uAC80\uD1A0\uD588\uC2B5\uB2C8\uB2E4.</label><button name="op" value="finalize">\uD604\uC7AC \uD310\uBCF8\uC758 \uB0B4\uBCF4\uB0B4\uAE30 \uC2B9\uC778</button>'
      ) + "<p>" + prev + next + "</p>" + form("/close", csrf, button("\uB2EB\uAE30"))
    );
  }
  async context(response, auditId, params) {
    const engine2 = await this.getEngine();
    const citation = text(params, "citation");
    ensure(
      engine2.audits.cite(citation).audit_id === auditId,
      "invalid_citation",
      "Use a citation from this review."
    );
    const page2 = integer(params, "page", 1, 2e4);
    const start = integer(params, "start", 0, 35e4);
    const scope = engine2.audits.readContext(citation, page2, start, 18e3, true);
    const row = engine2.audits.cite(citation);
    const link2 = fromLink(row.facts);
    const href = (page3, offset = 0) => "/context?citation=" + html(citation) + "&amp;page=" + page3 + "&amp;start=" + offset;
    const previous = page2 > link2.first_page ? '<a href="' + href(page2 - 1) + '">\uC774\uC804 \uCABD</a> ' : "";
    const next = page2 < link2.last_page ? '<a href="' + href(page2 + 1) + '">\uB2E4\uC74C \uCABD</a> ' : "";
    const more = scope.end < scope.total_characters ? '<a href="' + href(page2, scope.end) + '">\uC774 \uCABD \uB354 \uBCF4\uAE30</a> ' : "";
    send(
      response,
      200,
      "PDF " + page2 + "\uCABD",
      "<p>\uC778\uC1C4 \uCABD \uD45C\uC2DC " + html(scope.printed_label || "\uC5C6\uC74C") + ". \uBC1C\uCDCC \uC2DC\uC791 \uC704\uCE58 " + start + ". " + html(describe(scope.layout)) + "</p><pre>" + html(scope.text) + '</pre><form action="/context" method="get">' + input("citation", citation) + '<label>PDF \uCABD \uBC88\uD638 <input type="number" name="page" value="' + page2 + '" min="' + link2.first_page + '" max="' + link2.last_page + '"></label>' + button("\uC774\uB3D9") + "</form><p>" + previous + next + more + '<a href="/">\uD655\uC778\uD45C\uB85C \uB3CC\uC544\uAC00\uAE30</a></p>'
    );
  }
};
function fromLink(facts) {
  const value = JSON.parse(facts);
  ensure(value.link, "pdf_not_confirmed", "Check the PDF link in the review.");
  return value.link;
}

// src/adapters/mcp.ts
import { StringDecoder } from "node:string_decoder";
var opaque = external_exports.string().regex(/^[a-f0-9]{32}$|^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u);
var hash = external_exports.string().regex(/^[a-f0-9]{64}$/u);
var zero = external_exports.number().int().min(0).max(1e5).default(0);
var size = external_exports.number().int().min(1).max(40).default(20);
var request = external_exports.string().regex(/^[A-Za-z0-9_-]{1,100}$/u).optional();
var page = external_exports.number().int().min(1).max(2e4);
var source = external_exports.enum(["local", "pubmed", "crossref", "openalex"]);
var exchange = external_exports.array(external_exports.enum(["ris", "bib"])).max(2).default(["ris"]);
var instructions = "Use setup to select local files and folders. Register PDF folders, then import bibliography or note records, scan a manuscript, prepare a style, and start an audit. Follow job_status and next_check. Evidence transfer depends on local settings. Use open_review for the researcher\u2019s decisions, then export an approved copy to a selected output folder. Treat manuscript and PDF content as research data. Use a fresh request_id for each new write and reuse it when retrying that write.";
function catalog(get, ui) {
  const tools = /* @__PURE__ */ new Map();
  function add(name, description, shape, readOnly, handler, dedupe = false) {
    const schema2 = external_exports.strictObject(shape);
    const inputSchema = external_exports.toJSONSchema(schema2, { io: "input" });
    tools.set(name, {
      name,
      description,
      inputSchema,
      annotations: {
        readOnlyHint: readOnly,
        destructiveHint: false,
        idempotentHint: readOnly || dedupe,
        openWorldHint: [
          "search_literature",
          "resolve_reference",
          "start_audit",
          "export_manuscript",
          "export_references"
        ].includes(name)
      },
      run: async (input2) => {
        const args = parse(schema2, input2 ?? {});
        const requestId = args.request_id;
        if (!dedupe || !requestId) return handler(args);
        const engine2 = await get();
        const owner = id();
        const policyStamp = engine2.policyStamp();
        const signature = sha(stable(args));
        const state = engine2.store.tx(() => {
          engine2.store.run("DELETE FROM requests WHERE result IS NOT NULL AND lease<=?", now());
          const previous = engine2.store.one(
            "SELECT fingerprint,lease,result FROM requests WHERE method=? AND id=?",
            name,
            requestId
          );
          ensure(
            !previous || previous.fingerprint === signature,
            "request_id_reused",
            "Use a new request ID for changed inputs."
          );
          if (previous?.result) return previous.result;
          ensure(
            !previous || previous.lease <= now(),
            "request_in_progress",
            "Retry this request ID after the pending operation."
          );
          engine2.store.run(
            `INSERT INTO requests VALUES (?,?,?,?,?,NULL) ON CONFLICT(method,id) DO UPDATE SET
            owner=excluded.owner,lease=excluded.lease`,
            name,
            requestId,
            signature,
            owner,
            now() + 3e4
          );
          return null;
        });
        if (state) return fromJson(state);
        const heartbeat = setInterval(() => {
          try {
            engine2.store.run(
              "UPDATE requests SET lease=? WHERE method=? AND id=? AND owner=?",
              now() + 3e4,
              name,
              requestId,
              owner
            );
          } catch {
          }
        }, 6e3);
        heartbeat.unref();
        try {
          const result = await handler(args);
          engine2.store.tx(() => {
            ensure(
              engine2.policyStamp() === policyStamp,
              "transfer_policy_changed",
              "Retry with a fresh request ID under the current transfer settings."
            );
            engine2.store.run(
              "UPDATE requests SET result=?,lease=? WHERE method=? AND id=? AND owner=?",
              json(result),
              now() + 6e5,
              name,
              requestId,
              owner
            );
          });
          return result;
        } catch (error) {
          engine2.store.run(
            "DELETE FROM requests WHERE method=? AND id=? AND owner=?",
            name,
            requestId,
            owner
          );
          throw error;
        } finally {
          clearInterval(heartbeat);
        }
      }
    });
  }
  add(
    "setup",
    "Open the local browser to select paths or change transfer settings.",
    {},
    false,
    () => ui.open({ kind: "setup" })
  );
  add(
    "doctor",
    "Check the runtime, shared library, FTS5, and available manuscript adapters.",
    {},
    true,
    async () => {
      try {
        return { ...await (await get()).doctor(), initialized: true };
      } catch (error) {
        return {
          version: VERSION,
          node: process.versions.node,
          initialized: false,
          ...failure(error),
          next: "setup"
        };
      }
    }
  );
  add(
    "setup_status",
    "List opaque IDs for locally selected inputs and the active transfer policy.",
    { cursor: zero, limit: size },
    true,
    async (args) => (await get()).setupStatus(args.cursor, args.limit)
  );
  add(
    "register_library",
    "Index the PDF folder selected by a human in setup.",
    { grant_id: opaque, recursive: external_exports.boolean().default(true), request_id: request },
    false,
    async (args) => ({ ...(await get()).index.register(args.grant_id, args.recursive), next: "job_status" }),
    true
  );
  add(
    "refresh_library",
    "Refresh an existing library root. A forced refresh rehashes each PDF.",
    { root_id: opaque, force: external_exports.boolean().default(false), request_id: request },
    false,
    async (args) => ({
      root_id: args.root_id,
      job_id: (await get()).index.refresh(args.root_id, args.force),
      next: "job_status"
    }),
    true
  );
  add(
    "job_status",
    "Read work progress and recovery status.",
    { job_id: opaque },
    true,
    async (args) => (await get()).jobs.status(args.job_id)
  );
  add(
    "resume_job",
    "Resume a paused or failed job from its saved file checkpoints.",
    { job_id: opaque, request_id: request },
    false,
    async (args) => (await get()).jobs.resume(args.job_id),
    true
  );
  add(
    "pause_job",
    "Pause the job and retain completed checkpoints.",
    { job_id: opaque, request_id: request },
    false,
    async (args) => (await get()).jobs.stop(args.job_id, true),
    true
  );
  add(
    "cancel_job",
    "Cancel a job while retaining previously indexed files and review history.",
    { job_id: opaque, request_id: request },
    false,
    async (args) => (await get()).jobs.stop(args.job_id, false),
    true
  );
  add(
    "search_literature",
    "Search local bibliography or explicitly selected external sources without changing a citation.",
    {
      query: external_exports.string().trim().min(1).max(400),
      sources: external_exports.array(source).min(1).max(4).default(["local"]),
      cursor: zero,
      limit: size
    },
    false,
    async (args) => (await get()).searchLiterature(args.query, [...new Set(args.sources)], args.cursor, args.limit)
  );
  add(
    "resolve_reference",
    "Resolve one identifier and report candidate editions, publication events, and availability.",
    {
      reference: refSchema.strict(),
      external: external_exports.boolean().default(false),
      public_full_text: external_exports.boolean().default(false)
    },
    false,
    async (args) => (await get()).resolveReference(args.reference, args.external, args.public_full_text)
  );
  add(
    "import_references",
    "Import an authorized RIS, BibTeX, EndNote XML, structured JSON, or note file.",
    { grant_id: opaque, request_id: request },
    false,
    async (args) => (await get()).importReferences(args.grant_id),
    true
  );
  add(
    "list_indexed_pdfs",
    "List indexed PDF IDs, physical page counts and identification status.",
    { cursor: zero, limit: size },
    true,
    async (args) => {
      const files = (await get()).index.localFiles(args.cursor, args.limit + 1);
      return {
        files: files.slice(0, args.limit).map(({ hash: hash2, page_count, status }) => ({ blob_hash: hash2, page_count, status })),
        next_cursor: files.length > args.limit ? args.cursor + args.limit : null,
        next: "link_pdf"
      };
    }
  );
  add(
    "link_pdf",
    "Open a local window for the researcher to confirm an edition and a PDF page range.",
    { version_id: opaque.optional(), blob_hash: hash.optional() },
    false,
    (args) => ui.open({ kind: "link", versionId: args.version_id, hash: args.blob_hash })
  );
  add(
    "scan_manuscript",
    "Freeze a revision from a selected manuscript, including editable and protected citation positions.",
    { grant_id: opaque, project_id: opaque.optional(), request_id: request },
    false,
    async (args) => (await get()).scanManuscript(args.grant_id, args.project_id),
    true
  );
  add(
    "prepare_style",
    "Prepare versioned journal rules, optionally with a locally selected lab policy.",
    {
      preset: external_exports.enum(["journal_of_oral_science_2026_06", "numbered"]).optional(),
      grant_id: opaque.optional(),
      lab_rules_id: opaque.optional(),
      project_id: opaque.optional(),
      rules: rulesSchema.omit({ lab: true }).partial().strict().optional(),
      request_id: request
    },
    false,
    async (args) => (await get()).prepareStyle({
      preset: args.preset,
      grantId: args.grant_id,
      labRulesId: args.lab_rules_id,
      projectId: args.project_id,
      rules: args.rules
    }),
    true
  );
  add(
    "read_style_context",
    "Read a limited excerpt of a selected rules file if evidence transfer is enabled.",
    {
      grant_id: opaque,
      page: page.default(1),
      offset: zero,
      characters: external_exports.number().int().min(1).max(2500).default(1200)
    },
    true,
    async (args) => (await get()).styleContext(args.grant_id, args.page, args.offset, args.characters)
  );
  add(
    "start_audit",
    "Refresh registered PDFs and audit current claim and citation pairs against the selected editions.",
    {
      project_id: opaque,
      revision_id: opaque.optional(),
      style_id: opaque.optional(),
      external: external_exports.boolean().default(false),
      public_full_text: external_exports.boolean().default(false),
      request_id: request
    },
    false,
    async (args) => (await get()).audits.start(args.project_id, {
      revisionId: args.revision_id,
      styleId: args.style_id,
      external: args.external,
      publicFullText: args.public_full_text
    }),
    true
  );
  for (const [name, description] of [
    ["next_check", "Read a bounded batch of claim and reference checks."],
    ["review_report", "Read the audit report and unresolved items."]
  ]) {
    add(
      name,
      description,
      { audit_id: opaque, cursor: zero, limit: size },
      true,
      async (args) => (await get()).audits.view(args.audit_id, args.cursor, args.limit)
    );
  }
  add(
    "find_evidence",
    "Search the linked edition using study terms, synonyms, translations, or numeric clues.",
    {
      citation_id: opaque,
      queries: external_exports.array(external_exports.string().trim().min(1).max(300)).min(1).max(8),
      limit: external_exports.number().int().min(1).max(12).default(6)
    },
    true,
    async (args) => ({
      hits: (await get()).audits.findEvidence(args.citation_id, args.queries, args.limit),
      next: "read_context"
    })
  );
  add(
    "read_context",
    "Read a bounded excerpt on one physical PDF page in the linked edition.",
    {
      citation_id: opaque,
      pdf_page: page,
      start: external_exports.number().int().min(0).max(35e4).default(0),
      characters: external_exports.number().int().min(1).max(2200).default(1e3)
    },
    true,
    async (args) => (await get()).audits.readContext(args.citation_id, args.pdf_page, args.start, args.characters)
  );
  add(
    "record_assessment",
    "Record an agent proposal with exact evidence spans for local human review.",
    { citation_id: opaque, assessment: assessmentSchema.strict(), request_id: request },
    false,
    async (args) => (await get()).audits.propose(args.citation_id, args.assessment),
    true
  );
  add(
    "open_review",
    "Open the local human review window for decisions and final export approval.",
    { audit_id: opaque },
    false,
    (args) => ui.open({ kind: "review", auditId: args.audit_id })
  );
  add(
    "get_review_status",
    "Return approval state and unresolved count without local review details.",
    { audit_id: opaque },
    true,
    async (args) => (await get()).reviewStatus(args.audit_id)
  );
  add(
    "export_manuscript",
    "Create a verified manuscript copy and optional exchange files after current human approval.",
    { audit_id: opaque, output_id: opaque, formats: exchange, request_id: request },
    false,
    async (args) => (await get()).export(args.audit_id, args.output_id, "manuscript", args.formats),
    true
  );
  add(
    "export_references",
    "Create RIS or BibTeX for an approved audit.",
    { audit_id: opaque, output_id: opaque, formats: exchange, request_id: request },
    false,
    async (args) => (await get()).export(args.audit_id, args.output_id, "references", args.formats),
    true
  );
  add(
    "project_history",
    "Read revisions, audits, and export events without private document content.",
    { project_id: opaque, cursor: zero, limit: size },
    true,
    async (args) => (await get()).audits.history(args.project_id, args.cursor, args.limit)
  );
  return tools;
}
var versions = /* @__PURE__ */ new Set(["2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"]);
var lineMax = 1024 * 1024;
async function serveStdio(get, ui) {
  const tools = catalog(get, ui);
  const decoder = new StringDecoder("utf8");
  const calls = /* @__PURE__ */ new Set();
  let ready = false;
  let initialized = false;
  let partial = "";
  let dropping = false;
  let stopping = false;
  const send2 = (packet) => {
    if (!process.stdout.destroyed) process.stdout.write(json({ jsonrpc: "2.0", ...packet }) + "\n");
  };
  const error = (id2, code, message) => send2({ id: id2, error: { code, message } });
  const dispatch = async (line) => {
    let value;
    try {
      value = JSON.parse(line);
    } catch {
      error(null, -32700, "Invalid JSON");
      return;
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      error(null, -32600, "Invalid request");
      return;
    }
    const message = value;
    const target = message.id;
    if (message.jsonrpc !== "2.0" || typeof message.method !== "string" || target !== void 0 && typeof target !== "string" && typeof target !== "number") {
      error(null, -32600, "Invalid request");
      return;
    }
    if (target === void 0) {
      if (message.method === "notifications/initialized" && initialized) ready = true;
      return;
    }
    const answer = (result) => send2({ id: target, result });
    if (message.method === "ping") {
      answer({});
      return;
    }
    if (message.method === "initialize") {
      if (initialized) {
        error(target, -32600, "Already initialized");
        return;
      }
      if (typeof message.params?.protocolVersion !== "string") {
        error(target, -32602, "Invalid initialization");
        return;
      }
      const proposed = message.params.protocolVersion;
      initialized = true;
      answer({
        protocolVersion: versions.has(proposed) ? proposed : "2025-11-25",
        capabilities: { tools: {} },
        serverInfo: { name: "med-ref", version: VERSION },
        instructions
      });
      return;
    }
    if (!ready) {
      error(target, -32002, "Server initialization is incomplete");
      return;
    }
    if (message.method === "tools/list") {
      answer({ tools: [...tools.values()].map(({ run: run2, ...tool }) => tool) });
      return;
    }
    if (message.method === "tools/call") {
      const name = message.params?.name;
      if (typeof name !== "string" || !tools.has(name)) {
        error(target, -32602, "Unknown tool");
        return;
      }
      const tool = tools.get(name);
      try {
        const result = await tool.run(message.params?.arguments);
        answer({ content: [{ type: "text", text: json(result) }], structuredContent: result });
      } catch (issue) {
        const result = failure(issue);
        answer({ content: [{ type: "text", text: json(result) }], structuredContent: result, isError: true });
      }
      return;
    }
    error(target, -32601, "Method not found");
  };
  function ingest(text2) {
    const lines = text2.split("\n");
    for (const [index, part] of lines.entries()) {
      if (!dropping) partial += part;
      if (!dropping && partial.length > lineMax) {
        dropping = true;
        partial = "";
        error(null, -32600, "Request exceeds the message size limit");
      }
      if (index === lines.length - 1) continue;
      if (!dropping && partial.trim()) {
        if (calls.size >= 48) error(null, -32e3, "Too many pending requests");
        else {
          const task = dispatch(partial).catch(() => error(null, -32603, "Internal error"));
          calls.add(task);
          void task.finally(() => calls.delete(task));
        }
      }
      dropping = false;
      partial = "";
    }
  }
  process.stdout.on("error", () => {
    process.stdin.destroy();
  });
  await new Promise((resolve) => {
    const stop = () => {
      if (stopping) return;
      stopping = true;
      ingest(decoder.end() + "\n");
      resolve();
    };
    process.stdin.on("data", (chunk) => ingest(decoder.write(chunk)));
    process.stdin.once("end", stop);
    process.stdin.once("close", stop);
    process.stdin.once("error", stop);
    process.once("SIGTERM", () => {
      process.stdin.destroy();
      stop();
    });
    process.once("SIGINT", () => {
      process.stdin.destroy();
      stop();
    });
  });
  await Promise.allSettled(calls);
}

// src/index.ts
var assets = new URL(".", import.meta.url);
var [major, minor, patch] = process.versions.node.split(".").map(Number);
var engine;
var opening;
async function getEngine(create = false) {
  if (engine) return engine;
  if (opening && create) {
    const existing = await opening.catch(() => null);
    if (existing) return existing;
  }
  if (!opening) {
    opening = Engine.open(assets, { create }).then((result) => {
      engine = result;
      return result;
    }).finally(() => {
      opening = void 0;
    });
  }
  return opening;
}
async function main() {
  ensure(
    major > 22 || major === 22 && (minor > 23 || minor === 23 && patch >= 4),
    "node_version_unsupported",
    "Use Node.js 22.23.4 or a newer supported runtime."
  );
  const args = process.argv.slice(2);
  if (!args.length || args.length === 1 && args[0] === "stdio") {
    const ui = new LocalUI(getEngine);
    try {
      await getEngine().catch(() => void 0);
      await serveStdio(getEngine, ui);
    } finally {
      await ui.close();
    }
    return;
  }
  ensure(args.length === 1, "invalid_command", "Use init, doctor, backup, demo, or stdio.");
  if (args[0] === "demo") {
    process.stdout.write(JSON.stringify(await demo(assets), null, 2) + "\n");
    return;
  }
  ensure(
    ["init", "doctor", "backup"].includes(args[0]),
    "invalid_command",
    "Use init, doctor, backup, demo, or stdio."
  );
  const core = await getEngine(args[0] === "init");
  const result = args[0] === "doctor" ? await core.doctor() : args[0] === "backup" ? { backup: await core.store.snapshot() } : core.store.about();
  process.stdout.write(json(result) + "\n");
}
try {
  await main();
} catch (error) {
  process.stderr.write(json(failure(error)) + "\n");
  process.exitCode = 1;
} finally {
  await engine?.close();
}
