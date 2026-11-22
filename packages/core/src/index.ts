export {
  executeRegex,
  type RegexResult,
  type RegexMatch,
  type RegexOptions,
} from './regex/execute.js';

export {
  analyzeRegex,
  type RegexAnalysis,
  type RegexExplanation,
  type RegexComponent,
} from './regex/analyze.js';

export {
  parseJSON,
  stringifyJSON,
  type JSONParseResult,
} from './json/parse.js';

export {
  queryJSONPath,
  queryWithJq,
  jsonPathToJq,
  normaliseJsonPath,
  jqToJSONPath,
  type JSONPathQueryResult,
  type JSONPathOptions,
  type JSONPathResultType,
  type JSONPathFullResult,
} from './jsonpath/query.js';

export {
  convertToTypeScript,
  buildSchema,
  type TSConversionResult,
  type TSConversionOptions,
} from './typescript/convert.js';
