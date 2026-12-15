const icons={
 car:'M3 11 5.3 5Q6 4 7 4h10q1 0 1.7 1l2.3 6 M2 12q0-2 2-2h16q2 0 2 2v6H2z M4 18v2h2v-2m12 0v2h2v-2 M5 13l3 1m11-1-3 1 M9 16h6',
 top:'M6 5Q6 2 9 2h6q3 0 3 3v14q0 3-3 3H9q-3 0-3-3z M8 7l1 3h6l1-3 M8 18l1-3h6l1 3 M4 9h2m12 0h2',
 moon:'M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 dash:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 bars:'M4 20v-6h3v6z M11 20V4h3v16z M18 20V9h3v11z',
 list:'M8 6h13 M8 12h13 M8 18h13 M3 6h.2 M3 12h.2 M3 18h.2',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2 M12 17v.2',
 upload:'M4 15v5h16v-5 M12 15V3 M7 8l5-5 5 5',
 download:'M4 15v5h16v-5 M12 3v12 M7 10l5 5 5-5',
 layers:'m12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5',
 check:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7.5 12l3 3 6-6',
 bolt:'M14 2 4 14h7l-1 8 10-12h-7z',
 play:'M6 4v16l13-8z',pause:'M6 4h4v16H6zM14 4h4v16h-4z',
 step:'M5 5v14l10-7zM19 5v14',reset:'M3 4v6h6 M3 10a9 9 0 1 1 2 8',
 pulse:'M1 12h5l4-9 4 18 4-9h5',
 tune:'M3 6h8m4 0h6 M3 18h3m4 0h11 M3 12h13m4 0h1 M11 4h4v4h-4z M16 10h4v4h-4z M6 16h4v4H6z',
 arrow:'M4 12h16m-6-6 6 6-6 6',close:'m6 6 12 12m0-12L6 18',
 scan:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5 M3 12h5l2-4 4 8 2-4h5',
 eye:'M2 12Q12-3 22 12 12 27 2 12 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 cache:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0 M4 6v12a8 3 0 0 0 16 0V6 M4 12a8 3 0 0 0 16 0',
 sync:'M3 4v6h6 M3 10a9 9 0 0 1 16-4 M21 20v-6h-6 M21 14a9 9 0 0 1-16 4',
 history:'M3 4v6h6 M3 10a9 9 0 1 1 2 8 M12 7v5l3 2',
 screen:'M3 4h18v13H3z M12 17v4 M8 21h8',
 signal:'M12 12v.3 M8.5 8a5 5 0 0 0 0 8 M15.5 8a5 5 0 0 1 0 8 M5 5a10 10 0 0 0 0 14 M19 5a10 10 0 0 1 0 14',
 fault:'M3 8h3l3 8 5-12 4 12h3',warn:'M12 3 2 21h20z M12 10v4m0 3v.2',
 chip:'M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3'
}
export const iconPath=name=>icons[name]
export function icon(name){
 return '<svg width="18" height="18" viewBox="0 0 24 24" fill="'+(['play','pause'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'
}
export const serviceIcons=['bolt','cache','sync','history','screen','signal']
