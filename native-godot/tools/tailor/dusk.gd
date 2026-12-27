extends SceneTree
## Alternate Painted Dusk wardrobe for the five PersonData rigs.
## Use the native Godot art at b06a829fb (see Docs/art/RIGHTS_PEOPLE.md).
## Preserve the source project's maker notices. Stage outside the project:
## godot --headless --script /absolute/path/dusk.gd -- /empty/staging/art/heroes
## Original patterns, locks and swatches. Only the retained anatomy and joints
## are used for fitting. No new surface, texture lookup or runtime script.

const PEOPLE := ["hallam","aldric","edric","corin","isolde"]
const PAINT := ["353041","514252","74805a","958862","c88044","f5c877","32232a","653c2c",
	"95543a","c9b18d","732f28","a44730","39313e","524553","787574","aaa5a0","723d2b"]
const HIDE:=16
var target: String
var data: Resource
var skin: Resource
var fit: Resource
var scale_factor: float
var bulk: float
var part: int
var section: int
var swatches: Array[Vector2i]
var panel: Vector2i
# Height along the fabric at each ring, from the bound hem to the shoulders.
const WEFT := [0.0,.036,.09,.46,.73,.91,1.0]

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size()!=1 or not args[0].is_absolute_path() or not DirAccess.dir_exists_absolute(args[0]) or not DirAccess.get_files_at(args[0]).is_empty():
		push_error("Supply an empty staging folder, outside the source art")
		quit(1)
		return
	target=args[0]
	for who in PEOPLE:
		data=load("res://art/heroes/"+who+".res")
		if not data:
			quit(1)
			return
		skin=data.body
		fit=data.body_fit
		scale_factor=data.height/1.84
		bulk=1.0 if who in ["edric","aldric"] else 0.93 if who=="hallam" else 0.85
		# Extract only face, scalp, forearms, hands, eyes and neck.
		trim(skin,fit,[0,1,2,3,4,5],0 if who=="aldric" else 2)
		if not reserve_swatches():
			push_error("No clear dye space on "+who)
			quit(1)
			return
		for suffix in ["base","normal","orm"]:
			if not atlas(who,suffix,skin):
				quit(1)
				return
		if who=="aldric":
			trim(data.hair,data.hair_fit,[50,52,53])
			if not atlas(who,"hair",data.hair):
				quit(1)
				return
			begin(0)
			beard()
			# The new locks belong to the face. Repack once to extend the
			# forearm next, without joining the two armour cuts.
			trim(skin,fit,[0,1,2,3,4,5],2)
		begin(2)
		for arm:int in [13,34]:
			bracer(arm,data.rests[arm+1],data.rests[arm+2],1.0 if arm==13 else -1.0)
		tailor()
		fit_cuffs()
		if ResourceSaver.save(data,target.path_join(who+".res"),ResourceSaver.FLAG_COMPRESS)!=OK:
			quit(1)
			return
		print(who,"   ",skin.normal.size()," body vertices")
	quit()

func trim(m: Resource,f: Resource,keep: Array,last:=-1) -> void:
	var sections:=PackedInt32Array()
	var ids:=PackedInt32Array()
	var source:=PackedInt32Array()
	var index:=PackedInt32Array()
	index.resize(m.normal.size())
	index.fill(-1)
	# Keep each extension contiguous with the section that hides it.
	var order:=range(0,m.sections.size(),3)
	if last>=0:
		for offset in order:
			if m.sections[offset]==last:
				order.erase(offset)
				order.append(offset)
				break
	for i in order:
		var id:int=m.sections[i]
		var start:int=m.sections[i+1]
		var size:int=m.sections[i+2]
		if not keep.has(id):
			m.faces.erase(id)
			continue
		sections.append_array([id,ids.size(),size])
		for level in m.faces[id].size():
			var faces:PackedInt32Array=m.faces[id][level]
			for j in faces.size():
				faces[j]+=ids.size()-start
			m.faces[id][level]=faces
		for j in size:
			index[start+j]=ids.size()
			ids.append(start+j)
			for k in 4:
				source.append(4*(start+j)+k)
	m.sections=sections
	for prop in ["normal","uv","bones","weights","kind","at","mark"]:
		var obj:=f if prop in ["at","mark"] else m
		if obj[prop].is_empty(): continue
		var take:=ids if prop in ["normal","uv","at"] else source
		var out=obj[prop].duplicate()
		out.resize(take.size())
		var src=obj[prop]
		for j in take.size(): out[j]=src[take[j]]
		obj[prop]=out
	for key in f.ways.keys():
		if not keep.has(int(str(key).get_slice(":",0))): f.ways.erase(key)
		else:
			var indices:PackedInt32Array=f.ways[key][0]
			for j in indices.size(): indices[j]=index[indices[j]]
			f.ways[key][0]=indices

# Reserve whole tiles away from retained skin and eyes on each individual
# atlas. All three maps share UVs. Include padding at the smallest map size.
func reserve_swatches() -> bool:
	swatches.clear()
	var used:={}
	for levels in skin.faces.values():
		var idx:PackedInt32Array=levels[0]
		for i in range(0,idx.size(),3):
			var r:=Rect2(skin.uv[idx[i]],Vector2.ZERO)
			for k in [1,2]: r=r.expand(skin.uv[idx[i+k]])
			r=r.grow(8.0/1024)
			for y in range(floori(r.position.y*16),ceili(r.end.y*16)):
				for x in range(floori(r.position.x*16),ceili(r.end.x*16)):
					used[Vector2i(x,y)]=true
	for y in range(1,15):
		for x in range(1,15):
			if not used.has(Vector2i(x,y)): swatches.append(Vector2i(x,y))
			if swatches.size()==PAINT.size(): break
		if swatches.size()==PAINT.size(): break
	if swatches.size()!=PAINT.size(): return false
	for tile in swatches: used[tile]=true
	for y in range(1,13):
		for x in range(1,13):
			var clear:=true
			for i in 9:
				if used.has(Vector2i(x+i%3,y+i/3)): clear=false
			if clear:
				panel=Vector2i(x,y)
				return true
	return false

func pigment_uv(pigment:int,u:float,v:float) -> Vector2:
	return (Vector2(swatches[pigment])+Vector2(.2+.6*u,.2+.6*v))/16.0

func atlas(who:String,suffix:String,m:Resource) -> bool:
	var file:=who+"_"+suffix+".webp"
	var original:=Image.load_from_file(ProjectSettings.globalize_path("res://art/heroes/"+file))
	var size:=original.get_size()
	var image:=Image.create_empty(size.x,size.y,false,original.get_format())
	var bounds:=Rect2i(Vector2i.ZERO,size)
	for levels in m.faces.values():
		var idx:PackedInt32Array=levels[0]
		for i in range(0,idx.size(),3):
			var r:=Rect2(m.uv[idx[i]]*Vector2(size),Vector2.ZERO)
			for k in [1,2]: r=r.expand(m.uv[idx[i+k]]*Vector2(size))
			var box:=Rect2i(r).grow(4).intersection(bounds)
			image.blit_rect(original,box,box.position)
	if suffix!="hair":
		for i in PAINT.size():
			var c:=Color(PAINT[i])
			if suffix=="normal": c=Color("8080ff")
			if suffix=="orm": c=Color("ff6500") if i in [4,5] else Color("ffdf00")
			var tile:=Rect2i(swatches[i]*(size/16),size/16)
			image.fill_rect(tile,c)
			if i==HIDE and suffix=="base":
				wear_leather(image,tile)
			elif suffix=="base":
				# Broken twill highlights, baked into the existing colour map.
				for y in tile.size.y:
					for x in tile.size.x:
						var thread:=.028*cos(.44*x+.7*y)+.04*sin(.22*y-.07*x)+.025*cos(.13*x)
						image.set_pixelv(tile.position+Vector2i(x,y),Color(c.r*(1+thread),c.g*(1+thread),c.b*(1+thread)))
		paint_panel(image,suffix)
	return image.save_webp(target.path_join(file),true)==OK

# Burnishing follows the straps. The worn grain stays in its own tile
# so it never changes the colour of boots, hair or the hip pouch.
func wear_leather(image:Image,tile:Rect2i) -> void:
	var hide:=Color(PAINT[HIDE])
	var copper:=Color("ad6941")
	var shadow:=Color("372439")
	for y in tile.size.y:
		var v:=clampf((float(y)/tile.size.y-.2)/.6,0,1)
		for x in tile.size.x:
			var grain:=sin(.81*x+sin(.36*y))+cos(1.8*y+.25*x)
			var crease:=absf(sin(.23*y+.39*x+.36*sin(.71*x)))
			var rub:=.5+.5*cos(.21*x-.42*y+sin(.33*y))
			var edge:=smoothstep(.24,.38,absf(v-.5))
			var wear:=.20*rub+.24*(1-smoothstep(.04,.18,crease))*rub
			var c:=hide.lerp(copper,wear).lerp(shadow,.58*edge)
			image.set_pixelv(tile.position+Vector2i(x,y),c.lightened(.021*grain))

# One continuous piece of cloth across the whole back. The light still
# comes from the scene. Only the gathers and the thread relief are baked.
func paint_panel(image:Image,suffix:String) -> void:
	var unit:=image.get_width()/16
	var area:=Rect2i(panel*unit,Vector2i.ONE*(3*unit))
	if suffix=="normal":
		image.fill_rect(area,Color("8080ff"))
		return
	var wool:=Color(PAINT[embroidery(3,2)]).lerp(Color(PAINT[embroidery(3,3)]),.45)
	var gold:=Color(PAINT[5])
	var copper:=Color(PAINT[4])
	var dusk:=Color("35263f")
	var moss:bool=data.who==&"edric"
	var accent:=Color(PAINT[3]) if moss else copper
	for y in area.size.y:
		var v:=clampf((float(y)/unit-.15)/2.7,0,1)
		var row:=0
		while row<WEFT.size()-2 and v>=WEFT[row+1]: row+=1
		for x in area.size.x:
			var u:=clampf((float(x)/unit-.15)/2.7,0,1)
			var side:=minf(u,1-u)
			var border:=minf(side,1.35*v)
			var ridge:=absf(border-.052)
			# Lozenge chain inside two parallel lines of couching.
			var along:=v*13 if side<1.35*v else u*10
			var diamond:=absf(ridge/.019+absf(fposmod(along,1)-.5)*2-1)
			var stitch:=minf(absf(ridge-.027),diamond*.015)
			var thread:=1.0-smoothstep(.002,.006,stitch)
			var fold:=.5+.5*cos(8*PI*u+.35*sin(6*(.792+.676*v))*4*u*(1-u))
			var occlusion:=.22*fold+.32*smoothstep(.81,1,v)
			var at:=area.position+Vector2i(x,y)
			if suffix=="orm":
				image.set_pixelv(at,Color(1-.45*occlusion,.92-.4*thread,0))
				continue
			# Edric uses moss yarn for his stepped device instead of gold.
			var yarn:=embroidery(row,mini(7,int(side*16)))
			var inlay:=yarn==5 or (moss and yarn==3)
			var nap:=.025*cos(.9*x+.67*y)+.028*sin(.18*y+.11*x)+.016*cos(.83*x)
			var wool_tone:=wool.lerp(accent,.36 if inlay else .05)
			wool_tone=wool_tone.lerp(dusk,occlusion)
			wool_tone=wool_tone.lightened(.08*(1-fold)+nap)
			if border<.08: wool_tone=dusk.lerp(wool,.32)
			var metal:=copper.lerp(gold,.51+.32*cos(.5*y+.8*x))
			image.set_pixelv(at,wool_tone.lerp(metal,thread))

func begin(id:int) -> void:
	part=id
	if not skin.faces.has(id):
		skin.faces[id]=[]
		for level in skin.steps.size()+1: skin.faces[id].append(PackedInt32Array())
		skin.sections.append_array([id,skin.normal.size(),0])
	section=skin.sections.size()-3
	assert(skin.sections[section]==id and skin.sections[section+1]+skin.sections[section+2]==fit.at.size())

# Cross sections ordered from hem to collar. Each row is centre, two radii,
# joint, second joint, blend fraction and pigment. Pleats follow the warp.
func weave(rows:Array,n:int,dye:=0,axis:=Vector3.UP,fold:=0.0,levels:=0,first_level:=0) -> void:
	var u:=Vector3.RIGHT.slide(axis).normalized()
	var v:=u.cross(axis)
	var first:int=fit.at.size()
	# Split UVs at cloth/leather boundaries so triangles never sample
	# intervening colours or adjacent parts of the character.
	var rings:=[]
	var strips:=[]
	for j in rows.size()-1:
		var paint:int=rows[j][6]
		if j==0 or rows[j-1][6]!=paint: rings.append([j,paint])
		strips.append(rings.size()-1)
		rings.append([j+1,paint])
	for ring:Array in rings:
		var j:int=ring[0]
		var row:Array=rows[j]
		for i in n:
			var a:=TAU*i/n
			var pleat:=1.0 if part==40 else 1.0+fold*cos(6*a+0.17*j)
			var radial:Vector3=u*sin(a)*row[1]+v*cos(a)*row[2]
			var p:Vector3=row[0]+pleat*radial
			if part==41 and j>=3:
				# Lower the vamp toward the toe, keeping the heel and sole flat.
				p.y-=smoothstep(.15,.95,cos(a))*.018*sin(PI*(j-3)/4)
			fit.at.append(p)
			var normal:=radial.normalized()
			if part==13 or (part==10 and fold==0):
				# Elliptical belts and straps have wider highlights than tubes.
				normal=(u*sin(a)/row[1]+v*cos(a)/row[2]).normalized()
			if (part==10 and fold>0) or part==2 or part==12 or part==40 or part==41:
				# The ripple travels around an elliptical section. Use its
				# tangent so the weave catches light along the actual ribs.
				var tangent:Vector3=u*cos(a)*row[1]-v*sin(a)*row[2]
				tangent=tangent*pleat-radial*(6.0*fold*sin(6*a+.17*j))
				var lower:Array=rows[maxi(0,j-1)]
				var upper:Array=rows[mini(rows.size()-1,j+1)]
				var rise:Vector3=upper[0]-lower[0]+u*sin(a)*(upper[1]-lower[1])+v*cos(a)*(upper[2]-lower[2])
				normal=normal.lerp(tangent.cross(rise).normalized(),.78).normalized()
			skin.normal.append(normal)
			skin.uv.append(pigment_uv(ring[1],float(i)/n,float(j%2)))
			skin.bones.append_array([row[3],row[4],0,0])
			skin.weights.append_array([1.0-row[5],row[5],0.0,0.0])
			skin.kind.append_array([0,0,0,0])
			fit.mark.append_array([0,0,0,dye])
	skin.sections[section+2]+=n*rings.size()
	for level in range(first_level,levels if levels>0 else skin.faces[part].size()):
		var stride:=2 if level>0 and n>=10 else 1
		if level>=2 and n%4==0: stride=4
		if level>=2 and n==6: stride=2
		var faces:PackedInt32Array=skin.faces[part][level]
		for j:int in strips:
			for i in range(0,n,stride):
				var a:=first+j*n+i
				var b:=first+j*n+(i+stride)%n
				faces.append_array([a,a+n,b,b,a+n,b+n])
		skin.faces[part][level]=faces

func torso(rows:Array,dye:=0,fold:=0.0) -> void:
	var profile:=[]
	for r in rows:
		profile.append([Vector3(0,r[0],r[1])*scale_factor,r[2]*bulk,r[3]*bulk,r[4],r[5],r[6],r[7]])
	weave(profile,24,dye,Vector3.UP,fold)

func tube(a:Vector3,b:Vector3,rows:Array,j:int,k:int,dye:=0,n:=12) -> void:
	var profile:=[]
	for r in rows:
		profile.append([a.lerp(b,r[0]),r[1]*bulk,r[2]*bulk,j,k,r[3],r[4]])
	weave(profile,n,dye,(profile[-1][0]-profile[0][0]).normalized(),0.026)

# A gauntlet replaces most of the forearm. Draw only the wrist end of
# the sleeve in beneath it, keeping the elbow seam closed in mixed sets.
func fit_cuffs() -> void:
	var ids:=PackedInt32Array()
	var tucked:=PackedVector3Array()
	var marks:=PackedByteArray()
	for s in range(0,skin.sections.size(),3):
		if skin.sections[s]!=12: continue
		var first:int=skin.sections[s+1]
		for i in range(first,first+skin.sections[s+2]):
			var arm:int=skin.bones[4*i]
			var elbow:Vector3=data.rests[arm+1]
			var wrist:Vector3=data.rests[arm+2]
			var p:Vector3=fit.at[i]
			var along:float=(p-elbow).dot(wrist-elbow)/elbow.distance_squared_to(wrist)
			if along<=.14: continue
			ids.append(i)
			tucked.append(p.lerp(elbow.lerp(wrist,along),.55*smoothstep(.14,.47,along)))
			marks.append_array([0,0,0,0])
	for letter in ["l","i","s","h","g","b","z","v","o"]:
		fit.ways[StringName("12:hands-"+letter)]=[ids,tucked,marks]

# Bevelled leatherwork in the belt slot. A row gives width and height
# radii, depth, vertical offset and pigment for the band leading inward.
func leatherwork(origin:Vector3,yaw:float,rows:Array,arm:=-1,frame:=Basis.IDENTITY) -> void:
	if arm<0: frame=Basis(Vector3.UP,yaw)
	var first:int=fit.at.size()
	var outline:=[Vector2(.72,1),Vector2(1,.65),Vector2(1,-.65),Vector2(.72,-1),
		Vector2(-.72,-1),Vector2(-1,-.65),Vector2(-1,.65),Vector2(-.72,1)]
	for j in rows.size()-1:
		var base:int=fit.at.size()
		var a:Array=rows[j]
		var b:Array=rows[j+1]
		for k in 2:
			var r:Array=rows[j+k]
			for i in 8:
				var q:Vector2=outline[i]
				var p:=Vector3(q.x*r[0],q.y*r[1]+r[3],r[2])
				fit.at.append(origin+frame*p*bulk)
				var edge:=Vector3(q.x,q.y,0).normalized()
				var inward:float=(a[0]-b[0]+a[1]-b[1])*.5
				var normal:Vector3=edge*(b[2]-a[2])+Vector3.BACK*inward
				skin.normal.append(frame*normal.normalized())
				skin.uv.append(pigment_uv(a[4],(q.x+1)*.5,(q.y+1)*.5))
				skin.bones.append_array([0,9,0,0] if arm<0 else [arm,arm+1,0,0])
				skin.weights.append_array([.4,.6,0,0] if arm<0 else [0,1,0,0])
				skin.kind.append_array([0,0,0,0])
				fit.mark.append_array([0,0,0,0])
		for level in (1 if arm>=0 else skin.faces[part].size()):
			var faces:PackedInt32Array=skin.faces[part][level]
			# At range keep just the first rim and a filled octagon.
			if level>=2:
				if j==0 and rows.size()>3:
					for i in range(1,7): faces.append_array([base+8,base+8+i,base+9+i])
					skin.faces[part][level]=faces
				continue
			for i in 8:
				var l:=base+i
				var right:=base+(i+1)%8
				faces.append_array([l,right,l+8,right,right+8,l+8])
			if j==rows.size()-2:
				for i in range(1,7): faces.append_array([base+8,base+8+i,base+9+i])
			skin.faces[part][level]=faces
	skin.sections[section+2]+=fit.at.size()-first

# Each stitch follows both end bones of its strap segment. Skip stitches
# outside the nearest mesh, where a single thread is smaller than a pixel.
func stitch(band:Array) -> void:
	var first:int=fit.at.size()
	var faces:PackedInt32Array=skin.faces[part][0]
	for j in band.size()-1:
		var a:Array=band[j]
		var b:Array=band[j+1]
		var count:=maxi(2,roundi(a[0].distance_to(b[0])/.021))
		for side:float in [-1.0,1.0]:
			for i in count:
				var start:int=fit.at.size()
				for end:float in [.16,.8]:
					var t:float=(i+end)/count
					for offset:float in [-.002,.002]:
						var x:=side*(.021+offset)
						var centre:Vector3=a[0].lerp(b[0],t)
						fit.at.append(centre+Vector3(x,0,.011)*bulk)
						skin.normal.append(Vector3(side*.25,0,1).normalized())
						skin.uv.append(pigment_uv(9,end,.5))
						skin.bones.append_array([a[3],a[4],b[3],b[4]])
						skin.weights.append_array([(1-a[5])*(1-t),a[5]*(1-t),(1-b[5])*t,b[5]*t])
						skin.kind.append_array([0,0,0,0])
						fit.mark.append_array([0,0,0,0])
				faces.append_array([start,start+2,start+1,start+1,start+2,start+3])
	skin.faces[part][0]=faces
	skin.sections[section+2]+=fit.at.size()-first

func saddlery() -> void:
	# The lower edge follows the flared tunic. Dark turned edges surround
	# a narrow burnished welt, with the highlight just inside the fold.
	torso([[1.046,0,.238,.19,0,9,.43,6],[1.052,0,.25,.202,0,9,.46,8],
		[1.059,0,.249,.201,0,9,.48,6],[1.064,0,.246,.199,0,9,.50,7],
		[1.115,0,.225,.18,0,9,.68,8],[1.122,0,.224,.18,0,9,.70,6],
		[1.13,0,.213,.163,0,9,.72,6]])
	var centre:=Vector3(0,1.089*scale_factor,.193*bulk)
	# Antiqued brass frame, inset dark leather tongue and central pin.
	leatherwork(centre,0,[[.064,.044,-.014,0,6],[.067,.047,.01,0,4],
		[.064,.044,.019,0,5],[.059,.04,.022,0,4],[.048,.029,.022,0,5],
		[.045,.026,.018,0,6],[.045,.026,.012,0,7],[.001,.001,.014,0,7]])
	leatherwork(centre+Vector3.RIGHT*.019*bulk,0,[[.038,.006,.012,0,4],
		[.038,.006,.024,0,5],[.001,.001,.027,0,5]])
	# Slung at the opposite hip from the baldric. The flap overlaps a
	# shaded gusset, with a copper lip and a domed brass press stud.
	var hip:=Vector3(.156*bulk,1.015*scale_factor,.161*bulk)
	var yaw:=.72
	leatherwork(hip,yaw,[[.069,.073,-.029,0,6],[.086,.082,.018,0,7],
		[.083,.077,.05,0,8],[.078,.072,.054,0,6],[.073,.067,.055,0,7],
		[.001,.001,.058,0,7]])
	leatherwork(hip,yaw,[[.082,.045,.009,.045,6],[.089,.047,.058,.039,8],
		[.084,.045,.066,.039,6],[.079,.04,.068,.039,7],[.001,.001,.074,.039,7]])
	leatherwork(hip,yaw,[[.018,.035,.06,.004,6],[.016,.032,.078,.004,8],
		[.001,.001,.08,.004,8]])
	leatherwork(hip,yaw,[[.013,.013,.078,0,4],[.011,.011,.086,0,5],[.001,.001,.09,0,5]])

# Two opposed turns sit between the ankle binding and the rolled cuff.
# Wind away from the inside of each leg and lift the outer turn over
# the inner. Both stay with the shin, including when the ankle bends.
func wind_shin(knee:Vector3,heel:Vector3,bone:int,hand:float) -> void:
	var axis:=(knee-heel).normalized()
	var right:=Vector3.RIGHT.slide(axis).normalized()
	var front:=right.cross(axis)
	var first:int=fit.at.size()
	const STEPS:=18
	for turn:float in [-1.0,1.0]:
		var start:int=fit.at.size()
		for i in STEPS+1:
			var t:=float(i)/STEPS
			var a:=hand*(turn*(t-.5)*TAU*1.22+.22)
			var out:=right*sin(a)+front*cos(a)
			var slope:=(right*cos(a)-front*sin(a))*turn*hand
			for edge:float in [-1.0,0.0,1.0]:
				var h:=lerpf(.716,.32,t)-.021*edge
				var rise:=clampf((.68-h)/.32,0,1)
				# Allow for the chords of the 18-segment winding. Recess
				# the ends into the welt instead of leaving a floating edge.
				var tuck:=1.0-smoothstep(0,.07,minf(t,1-t))
				var loft:=.006+.002*turn+.002*(1-absf(edge))-.017*tuck
				var radial:=right*sin(a)*lerpf(.086,.1,rise)+front*cos(a)*lerpf(.093,.107,rise)
				fit.at.append(knee.lerp(heel,h)+(radial+out*loft)*bulk)
				skin.normal.append((out+(axis-.22*slope)*.48*edge).normalized())
				skin.uv.append(pigment_uv(8 if turn>0 else 7,t,.5+.45*edge))
				skin.bones.append_array([bone,0,0,0])
				skin.weights.append_array([1,0,0,0])
				skin.kind.append_array([0,0,0,0])
				fit.mark.append_array([0,0,0,0])
		# Retain the original shaft and its existing triangle cost at range.
		for level in 2:
			var faces:PackedInt32Array=skin.faces[part][level]
			var stride:=1+level
			for i in range(0,STEPS,stride):
				for j in range(0,2,stride):
					var l:=start+i*3+j
					var r:=l+3*stride
					if turn*hand<0:
						var tmp:=l
						l=r
						r=tmp
					faces.append_array([l,l+stride,r,r,l+stride,r+stride])
			skin.faces[part][level]=faces
	# A shallow brass tack pins the crossing. Its rim shares the shin
	# joint and disappears with the bindings on distant meshes.
	var out:=front.rotated(axis,hand*.22)
	skin.sections[section+2]+=fit.at.size()-first
	stud(knee.lerp(heel,.518)+out*.112*bulk,out,axis,bone,.012)

func stud(centre:Vector3,out:Vector3,axis:Vector3,bone:int,radius:float) -> void:
	var pin:int=fit.at.size()
	var across:=axis.cross(out)
	for i in 9:
		var rim:=across*cos(TAU*i/8)+axis*sin(TAU*i/8)
		var crown:=i==8
		fit.at.append(centre+(out*.006 if crown else rim*radius)*bulk)
		skin.normal.append(out if crown else (out+rim).normalized())
		skin.uv.append(pigment_uv(5,.5,.5))
		skin.bones.append_array([bone,0,0,0])
		skin.weights.append_array([1,0,0,0])
		skin.kind.append_array([0,0,0,0])
		fit.mark.append_array([0,0,0,0])
	for i in 8:
		skin.faces[part][0].append_array([pin+8,pin+(i+1)%8,pin+i])
	skin.sections[section+2]+=fit.at.size()-pin

func sleeve(arm:int,elbow:Vector3,wrist:Vector3) -> void:
	tube(elbow,wrist,[[.99,.033,.034,1,0],[.955,.049,.05,1,1],
		[.865,.055,.056,1,6],[.80,.062,.063,1,HIDE],[.41,.078,.080,1,6],
		[.36,.082,.083,1,1],[.29,.088,.088,1,0],[.16,.09,.09,.97,1],
		[-.14,.084,.083,.51,0]],arm,arm+1)

# Fastenings belong to the bare forearm. Gauntlets remove section 2
# entirely while the cloth in section 12 stays under the elbow.
# Keep the silhouette and arm cuts at every distance. Only close meshes
# carry the rolled edging, leather keepers and raised brass hardware.
func bracer(arm:int,elbow:Vector3,wrist:Vector3,side:float) -> void:
	var up:=(elbow-wrist).normalized()
	var right:=Vector3.RIGHT.slide(up).normalized()
	var front:=right.cross(up)
	# Crease the leather inward at both ends. The bright edge is a bevel
	# facing the light and the dark return lies under the fastener.
	for end in 2:
		var t:=.735 if end==0 else .47
		var r:=.066 if end==0 else .077
		var rows:=[]
		for step:Array in [[.061,-.004,6],[.05,.005,8],[.036,.007,7],
				[-.032,.008,8],[-.046,.008,6],[-.061,0,6]]:
			var radius:float=(r+step[1])*bulk
			rows.append([elbow.lerp(wrist,t+step[0]),radius,radius,arm,arm+1,1.0,step[2]])
		weave(rows,12,0,up,0.0,2)
		# Mirror the closures across the body.
		for angle:float in [-.55,.55,1.65,2.75]:
			var outward:=front*cos(angle)+right*sin(angle)*side
			var centre:=elbow.lerp(wrist,t)+outward*(r+.006)*bulk
			var frame:=Basis(up.cross(outward),up,outward)
			if angle==.55 and end==1:
				leatherwork(centre,0,[[.024,.016,-.006,0,6],[.025,.017,.003,0,4],
					[.022,.014,.007,0,5],[.016,.009,.007,0,6],[.015,.008,.004,0,7],
					[.001,.001,.005,0,7]],arm,frame)
			else:
				stud(centre,outward,up,arm+1,.009)

# The baldric disappears behind the mantle. Bring its shoulder end over
# the fold to carry a bedroll, all on the same chest joint as the yoke.
# At walking distance keep the outline and two dark bindings. Reuse the
# triangle budget of the rear strap and rivets buried under the cape.
func trail_roll() -> void:
	var centre:=Vector3(0,1.305*scale_factor,-.304*bulk)
	var axis:=Vector3(1,.16,0).normalized()
	var top:=Vector3(-axis.y,axis.x,0)
	var blanket:=[]
	# Recess the cut ends in alternating turns of wool and shadow.
	var end:=[[.209,.001,6],[.212,.021,3],[.216,.031,6],[.212,.039,2],
		[.22,.057,6],[.218,.063,3],[.205,.074,2],[.17,.076,2]]
	for side:float in [-1.0,1.0]:
		for i in end.size():
			var k:=i if side<0 else end.size()-1-i
			var r:Array=end[k]
			var tone:int=end[maxi(0,k-1)][2] if side>0 else r[2]
			blanket.append([centre+axis*side*r[0]*bulk,r[1]*bulk,r[1]*bulk,11,11,0,tone])
	weave(blanket,12,0,axis,.035,1)
	var outline:=[]
	for r:Array in [[-.215,.002,1],[-.209,.071,2],[-.145,.076,HIDE],[-.101,.076,2],
			[.101,.076,HIDE],[.145,.076,2],[.209,.071,1],[.215,.002,1]]:
		outline.append([centre+axis*r[0]*bulk,r[1]*bulk,r[1]*bulk,11,11,0,r[2]])
	weave(outline,12,0,axis,0,0,1)
	for side:float in [-1.0,1.0]:
		var anchor:=centre+axis*side*.123*bulk
		var keeper:=[]
		for r:Array in [[-.023,.072,6],[-.02,.081,8],[-.016,.083,HIDE],
				[.016,.083,8],[.02,.081,6],[.023,.072,6]]:
			keeper.append([anchor+axis*r[0]*bulk,r[1]*bulk,r[1]*bulk,11,11,0,r[2]])
		weave(keeper,12,0,axis,0,1)
		leatherwork(anchor+Vector3.FORWARD*.081*bulk,0,[
			[.026,.021,-.005,0,4],[.025,.02,.005,0,5],[.019,.014,.006,0,6],
			[.018,.013,.002,0,HIDE]],10,Basis(-axis,top,Vector3.FORWARD))
	var sling:=[]
	for r:Array in [[.122,1.37,-.29],[.125,1.408,-.235],[.147,1.46,-.211],
			[.151,1.49,-.164],[.141,1.505,-.117]]:
		sling.append([Vector3(r[0]*bulk,r[1]*scale_factor,r[2]*bulk),.032*bulk,.013*bulk,11,11,0,HIDE])
	weave(sling,12,0,Vector3(0,1,.85).normalized())

func tailor() -> void:
	var joint:PackedVector3Array=data.rests
	begin(10)
	torso([[.81,0,.295,.237,52,53,.5,6],[.826,0,.296,.237,52,53,.5,4],
		[.841,0,.29,.232,52,53,.5,3],[.96,0,.266,.211,0,9,.1,2],
		[1.14,0,.186,.148,0,9,.75,2],[1.21,0,.21,.172,9,10,.65,3],
		[1.4,0,.235,.182,10,11,.9,2],[1.49,0,.248,.155,11,31,.06,2],
		[1.54,0,.133,.112,11,31,.21,2]],3,.048)
	# Carry the mantle ground colour round the shoulders.
	var ground:=embroidery(3,2)
	var light:=embroidery(3,3)
	torso([[1.384,0,.286,.21,11,31,0,6],[1.397,0,.286,.212,11,31,0,4],
		[1.407,0,.286,.213,11,31,0,ground],[1.481,0,.341,.198,11,31,.06,light],
		[1.52,0,.31,.181,11,31,.13,ground],[1.551,0,.142,.118,11,31,.31,6],
		[1.569,0,.117,.12,11,31,.48,9],[1.58,0,.078,.081,11,31,.5,9]],0,.038)
	# The front baldric continues over the yoke to the roll.
	var band:=[]
	for r:Array in [[-.155,1.067,.151,9,0,.4],[-.11,1.142,.165,9,0,.22],[-.085,1.19,.175,9,10,.52],[.025,1.323,.192,10,11,.56],[.12,1.424,.175,11,31,.02]]:
		band.append([Vector3(r[0]*bulk,r[1]*scale_factor,r[2]*bulk),.034*bulk,.012*bulk,r[3],r[4],r[5],7])
	weave(band,10)
	stitch(band)
	for row:Array in band:
		var c:Vector3=row[0]+Vector3.BACK*bulk*.013
		tube(c,c+Vector3.BACK*.009,[[0,.009,.009,0,4],[1,.005,.005,0,5],[1.1,.001,.001,0,5]],row[3],row[3],0,6)
	fall()
	trail_roll()
	begin(13)
	saddlery()
	var brooch:=Vector3(.11*bulk,1.458*scale_factor,.165*bulk)
	tube(brooch,brooch+Vector3.BACK*.058,[[0,.042,.043,0,6],[.5,.048,.047,0,4],[.72,.042,.041,0,5],[.73,.031,.03,0,6],[1,.012,.012,0,5],[1,.001,.001,0,5]],11,11,0,8)
	# Group both sides of each slot together for armour cuts.
	for piece:int in [11,12,30,32,31,40,41]:
		begin(piece)
		for side:int in [0,1]:
			var arm:=13+side*21
			var leg:=1+side*4
			var hand:=joint[arm+2]
			var elbow:=joint[arm+1]
			if piece==11:
				tube(joint[arm],elbow,[[1.06,.082,.081,.6,7],[.94,.09,.09,.38,1],[.72,.096,.098,.04,0],[.63,.101,.102,0,4],[.59,.102,.105,0,2],[.32,.119,.117,0,2],[0,.118,.115,0,3],[-.18,.071,.071,0,2]],arm,arm+1,3)
			if piece==12:
				sleeve(arm,elbow,hand)
			if piece==30:
				tube(joint[leg],joint[leg+1],[[.92,.083,.087,.25,12],[.74,.096,.098,0,13],[.48,.098,.103,0,12],[.2,.089,.093,0,13],[-.15,.066,.076,0,12]],leg,leg+1)
			if piece==32:
				tube(joint[leg],joint[leg+1],[[1.19,.073,.074,1,12],[1.06,.086,.087,.79,13],[1,.085,.09,.52,12],[.95,.093,.092,.35,13],[.86,.089,.093,.2,12]],leg,leg+1)
			var knee:=joint[leg+1]
			var heel:=joint[leg+2]
			if piece==31:
				tube(knee,heel,[[.97,.06,.06,0,12],[.4,.079,.083,0,12],[.11,.075,.075,0,13]],leg+1,leg+2)
			if piece==40:
				tube(knee,heel,[[.95,.067,.067,.54,6],[.76,.074,.079,.1,7],
					[.72,.085,.091,0,8],[.68,.086,.093,0,6],[.36,.1,.107,0,7],
					[.32,.11,.116,0,4],[.30,.111,.119,0,7],[.205,.107,.114,0,8],
					[.2,.078,.078,0,6]],leg+1,leg+2)
				wind_shin(knee,heel,leg+1,1.0 if side==0 else -1.0)
			if piece==41:
				var foot:=[]
				for r in [[.009,.073,.001,.001,6],[.01,.073,.084,.163,6],
					[.035,.073,.089,.167,8],[.044,.073,.089,.166,6],
					[.079,.07,.083,.158,7],[.115,.049,.082,.131,7],
					[.157,0,.079,.084,6],[.177,0,.067,.074,7]]:
					foot.append([Vector3(heel.x,r[0],heel.z+r[1]*bulk),r[2]*bulk,r[3]*bulk,leg+2,leg+3,0, r[4]])
				weave(foot,16)

# The same seven rows cut five different hems. The player's view from
# behind keeps the silhouette and woven device even with the coat dyed.
func hem(x:float) -> float:
	match data.who:
		&"hallam": return .44*absf(x)
		&"edric": return .35+.32*x
		&"corin": return .32+.26*cos(PI*x)
		&"isolde": return .12+.35*absf(x)+.24*maxf(0,1-5*absf(x))
	return .21*x*x+.29*maxf(0,1-4*absf(x))

func embroidery(row:int,edge:int) -> int:
	if row==0 or edge==0: return 6
	if row==1 or edge==1: return 4
	var shade:=edge%2
	match data.who:
		&"hallam":
			if edge==9-row or edge==11-row: return 5
			return 12+shade
		&"edric":
			if edge==7 or edge==row+1: return 3
			return 2 if shade else 6
		&"corin":
			if row==2 and shade: return 5
			return 7+shade
		&"isolde":
			if edge==5+absi(4-row) or (row==4 and edge==7): return 5
			return 12 if shade else 1
	if edge==9-row and row<5: return 5
	return 10+shade

# Ease the fabric out past the back of the baldric, then gather it at
# the yoke. Shape and normals use the same grid across all embroidery UVs.
func drape(row:Array,h:int) -> Vector3:
	var x:float=(h-8)/8.0
	var y:float=row[0]+maxf(0,1.12-row[0])*hem(x)
	var gather:=smoothstep(1.18,1.48,y)
	var wave:=cos(x*PI*4+.35*sin(y*6.0)*(1.0-x*x))
	var z:float=-row[2]+x*x*.078+lerpf(.016,.003,gather)*wave
	return Vector3(x*row[1]*bulk,y*scale_factor,z*bulk)

func fall() -> void:
	var rows:=[[.792,.228,.277,53,0,.22],[.816,.233,.275,53,0,.25],
		[.853,.238,.271,53,0,.28],[1.104,.225,.236,0,9,.62],
		[1.284,.233,.246,10,11,.38],[1.406,.252,.252,11,31,.03],[1.468,.259,.229,11,31,.06]]
	var grid:Array[PackedVector3Array]=[]
	for row:Array in rows:
		var line:=PackedVector3Array()
		for h in 17: line.append(drape(row,h))
		grid.append(line)
	for j in rows.size()-1:
		for i in 16:
			var first:int=fit.at.size()
			for k in [j,j+1]:
				var r:Array=rows[k]
				for h in [i,i+1]:
					var across:=grid[k][mini(h+1,16)]-grid[k][maxi(0,h-1)]
					var up:=grid[mini(k+1,rows.size()-1)][h]-grid[maxi(0,k-1)][h]
					fit.at.append(grid[k][h])
					skin.normal.append(up.cross(across).normalized())
					skin.uv.append((Vector2(panel)+Vector2.ONE*.15+Vector2(h/16.0,WEFT[k])*2.7)/16.0)
					skin.bones.append_array([r[3],r[4],0,0])
					skin.weights.append_array([1.0-r[5],r[5],0,0])
					skin.kind.append_array([0,0,0,0])
					fit.mark.append_array([0,0,0,0])
			for level in skin.faces[part].size():
				skin.faces[part][level].append_array([first,first+1,first+2,first+1,first+3,first+2])
			skin.sections[-1]+=4

func beard() -> void:
	# Swept cheek locks and a split moustache follow the head, not the neck.
	for side in [-1.0,1.0]:
		for i in 9:
			var t:=i/8.0
			var root:=Vector3(side*(.012+.063*t),1.628+.081*t*t,.148-.087*t*t)
			var point:=Vector3(side*(.006+.072*t),1.49+.11*t+.012*sin(32*t),.183-.08*t*t)
			tube(root,point,[[1,.001,.001,0,13],[.7,.014,.019,0,14],[.38,.022,.026,0,15 if i%3==0 else 14],[.15,.021,.022,0,14],[0,.009,.015,0,13]],32,32,4,8)
		for i in 3:
			tube(Vector3(0,1.663+i*.002,.155),Vector3(.064*side,1.614+i*.008,.154-i*.006),[[1,.001,.001,0,13],[.56,.014,.014,0,15],[.23,.015,.016,0,14],[0,.007,.007,0,14]],32,32,4,8)
