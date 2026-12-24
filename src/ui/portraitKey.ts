/** Which portrait a named speaker gets ('stranger' for someone unnamed). */
export function portraitKey(name: string): string {
  const n = name.toLowerCase();
  const keys: Array<[string, string]> = [
    ['kavita', 'kavita'], ['meera', 'meera'], ['farah', 'farah'], ['anwar', 'anwar'], ['pinto', 'pinto'], ['bhosale', 'bhosale'],
    ['ganpat', 'ganpat'], ['agnes', 'agnes'], ['havaldar more', 'more'], ['pawar', 'pawar'], ['bhau', 'bhau'], ['joseph', 'joseph'],
    ['sunita', 'sunita'], ['sewadar', 'sewadar'], ['father', 'father'], ['radio', 'radio'],
    ['kale', 'kale'], ['kamble', 'kamble'], ['sakharam', 'sakharam'], ['kulkarni', 'kulkarni'], ['ramdas', 'ramdas'],
    ['aaji', 'aaji'], ['shalini', 'shalini'], ['souza', 'keeper'], ['baban', 'baban'], ['khalil', 'khalil'], ['nalini', 'nalini'], ['asmita', 'asmita'],
    ['desai', 'desai'], ['joshi', 'joshi'], ['imran', 'imran'], ['sana', 'sana'], ['nana', 'nana'], ['priya', 'priya'], ['mohit', 'mohit'],
    ['meenu', 'meenu'], ['tara', 'tara'], ['chotu', 'chotu'], ['aarav', 'aarav'], ['their mother', 'mother'],
    ['latha', 'latha'], ['rekha', 'rekha'], ['rohan', 'rohan'], ['sonali', 'sonali'], ['kabir', 'kabir'], ['nair', 'nair'], ['kashibai', 'kashibai'], ['patil kaka', 'kaka'],
    ['patil kaki', 'kaki'], ['vastad', 'vastad'], ['nandu', 'nandu'], ['philomena', 'philomena'], ['rathod', 'subedar'], ['veer', 'veer'],
  ];
  for (const [k, v] of keys) if (n.includes(k)) return v;
  // (Too short to look for inside other names.)
  if (n === 'om') return 'om';
  return 'stranger';
}
