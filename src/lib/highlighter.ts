import { PrismLight } from 'react-syntax-highlighter';
import bash from 'react-syntax-highlighter/dist/esm/languages/prism/bash';
import c from 'react-syntax-highlighter/dist/esm/languages/prism/c';
import cpp from 'react-syntax-highlighter/dist/esm/languages/prism/cpp';
import csharp from 'react-syntax-highlighter/dist/esm/languages/prism/csharp';
import diff from 'react-syntax-highlighter/dist/esm/languages/prism/diff';
import docker from 'react-syntax-highlighter/dist/esm/languages/prism/docker';
import go from 'react-syntax-highlighter/dist/esm/languages/prism/go';
import groovy from 'react-syntax-highlighter/dist/esm/languages/prism/groovy';
import ini from 'react-syntax-highlighter/dist/esm/languages/prism/ini';
import java from 'react-syntax-highlighter/dist/esm/languages/prism/java';
import javascript from 'react-syntax-highlighter/dist/esm/languages/prism/javascript';
import json from 'react-syntax-highlighter/dist/esm/languages/prism/json';
import jsx from 'react-syntax-highlighter/dist/esm/languages/prism/jsx';
import kotlin from 'react-syntax-highlighter/dist/esm/languages/prism/kotlin';
import markdown from 'react-syntax-highlighter/dist/esm/languages/prism/markdown';
import markup from 'react-syntax-highlighter/dist/esm/languages/prism/markup';
import php from 'react-syntax-highlighter/dist/esm/languages/prism/php';
import properties from 'react-syntax-highlighter/dist/esm/languages/prism/properties';
import python from 'react-syntax-highlighter/dist/esm/languages/prism/python';
import ruby from 'react-syntax-highlighter/dist/esm/languages/prism/ruby';
import rust from 'react-syntax-highlighter/dist/esm/languages/prism/rust';
import scala from 'react-syntax-highlighter/dist/esm/languages/prism/scala';
import sql from 'react-syntax-highlighter/dist/esm/languages/prism/sql';
import swift from 'react-syntax-highlighter/dist/esm/languages/prism/swift';
import toml from 'react-syntax-highlighter/dist/esm/languages/prism/toml';
import tsx from 'react-syntax-highlighter/dist/esm/languages/prism/tsx';
import typescript from 'react-syntax-highlighter/dist/esm/languages/prism/typescript';
import yaml from 'react-syntax-highlighter/dist/esm/languages/prism/yaml';

// The light Prism build with only the languages that scans and their write-ups use, instead of all
// 300 (the full set was over half of the app's JavaScript). Every language languageFor() can
// return is here; anything else is shown as plain text.
const LANGUAGES = {
  bash, c, cpp, csharp, diff, docker, go, groovy, ini, java, javascript, json, jsx, kotlin, markdown,
  markup, php, properties, python, ruby, rust, scala, sql, swift, toml, tsx, typescript, yaml,
};
for (const [name, language] of Object.entries(LANGUAGES)) PrismLight.registerLanguage(name, language);

// Names that write-ups use but Prism registers under another name. Prism's own aliases (js, html,
// xml, yml, cs, md, shell, dockerfile) already work.
const ALIASES: Record<string, string> = {
  sh: 'bash', zsh: 'bash', console: 'bash', shell: 'bash',
  gradle: 'groovy', kt: 'kotlin', kts: 'kotlin', py: 'python', rb: 'ruby', ts: 'typescript',
  'c++': 'cpp', 'c#': 'csharp', golang: 'go', jsonc: 'json', json5: 'json', pom: 'markup',
};

/** The registered name for a fence or file language, or 'text' for plain text. */
export const highlightLanguage = (language: string | undefined): string => {
  const name = (language || '').toLowerCase();
  return ALIASES[name] || name || 'text';
};

export { PrismLight as SyntaxHighlighter };
