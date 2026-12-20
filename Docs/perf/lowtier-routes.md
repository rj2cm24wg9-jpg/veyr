# Low-tier route performance

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. Use B3's Q05 Hearthfen camera and benchmark method. Compare the Low renderer on main, V10 farming (`f155e35`) and W02 excavation (`456c862`), keeping unmerged gameplay off this branch. Capture matched desktop and touch-portrait evidence before and after the renderer change.

Low budget: 120 draws and 250,000 triangles. Headless SwiftShader evidence measures render counts, not device frame time or frame rate.
