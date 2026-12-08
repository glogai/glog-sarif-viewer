// The single source of truth for links from the app to its public source repository. Every
// place that offers the source (the welcome card, the header) must use this constant so the
// guard test in repoLink.test.ts can keep it pointed at the public repo: nothing shipped in
// this build may reference the private glog-sarif repository.
export const PUBLIC_REPO_URL = 'https://github.com/glogai/glog-sarif-viewer';
