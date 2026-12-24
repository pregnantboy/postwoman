from draw import *
def A():
    g=word('Postman',wght=800,opsz=36,track=-6)
    x0,y0,x1,y1=g[1].bounds; cx=(x0+x1)/2
    # the postie's own cap (assets/postie), squared up: dome, band-and-peak, envelope badge. Drawn round x=80 like the art.
    S=lambda s:tf(path(s),s=8.3)
    dome=S('M80 41 C58 41 48 40 50 31 C52 22 64 17 80 17 C96 17 108 22 110 31 C112 40 102 41 80 41 Z')
    peak=S('M45 41.5 C46 38 56 38.6 80 38.6 C104 38.6 114 38 115 41.5 C115.5 45 108 45.6 100 46.4 C94 49.6 66 49.6 60 46.4 C52 45.6 44.5 45 45 41.5 Z')
    badge=tf(P((70.5,21.6),(89.5,21.6),(89.5,34.6),(70.5,34.6)),s=8.3)
    vee=tf(P((70.5,21),(74.6,21),(80,25.8),(85.4,21),(89.5,21),(89.5,23.6),(80,31.6),(70.5,23.6)),s=8.3)
    T=lambda p:tf(p,-8,664,350,cx-664+6,y0-350+22)
    dome,peak,badge,vee=map(T,(dome,peak,badge,vee))
    gap=grow(U(dome,peak),36)
    face=D(g[1],gap)
    TL=P((0,0),(1000,0),(1000,1000),(0,1000))
    K=lambda q:tf(q,s=1.58,sy=1.72)
    cp=K(U(dome,peak)); bb=K(T(tf(P((70,21.5),(90,21.5),(90,34),(70,34)),s=8.3)))
    cr,pk=K(D(dome,peak)),K(peak); bv=K(T(tf(D(P((70,21.5),(90,21.5),(90,34),(70,34)),P((70,21.5),(73.6,21.5),(80,26.6),(86.4,21.5),(90,21.5),(90,22.9),(80,31.2),(70,22.9))),s=8.3)))
    ox,oy=500-(cp.bounds[0]+cp.bounds[2])/2,70-cp.bounds[1]; cp=tf(cp,dx=ox,dy=oy); bb,cr,pk,bv=[tf(q,dx=ox,dy=oy) for q in (bb,cr,pk,bv)]
    fo=tf(g[1],s=1.5,sy=1.5); fb_=fo.bounds; fo=op(D(tf(fo,dx=500-(fb_[0]+fb_[2])/2,dy=1130-fb_[3]),grow(cp,45)),TL,PathOp.INTERSECTION)
    face2=op(D(tf(circ(0,0,1),s=390,sy=420,dx=500,dy=640),grow(cp,0)),TL,PathOp.INTERSECTION)
    fav=dict(fcrown=cr,fpeak=pk,fbv=bv,fo=fo,fcap=D(cp,bb),fb=bb,face2=face2)
    return dict(**fav,letters=U(D(g[0],gap),face,*[D(l,gap) for l in g[2:]]),face=face,crown=D(dome,peak),peak=peak,badge=D(badge,vee),cap=D(U(dome,peak),D(badge,vee)))
def perf(w,h,p,r):
    s=P((0,0),(w,0),(w,h),(0,h)); hs=[]
    nx,ny=round(w/p),round(h/p)
    for i in range(nx+1): hs+=[circ(i*w/nx,0,r),circ(i*w/nx,h,r)]
    for i in range(1,ny): hs+=[circ(0,i*h/ny,r),circ(w,i*h/ny,r)]
    return D(s,U(*hs))
def B():
    # a pair still joined at the perforation: Post | man
    p=200; r=66; h=6*p
    g=word('Postman',wght=800,opsz=36,track=-6); L1,L2=tf(U(*g[:4]),s=.95),tf(U(*g[4:]),s=.95); a,b=L1.bounds,L2.bounds
    n1=round((a[2]-a[0]+440)/p); n2=round((b[2]-b[0]+440)/p); print('margins',n1*p-a[2]+a[0],n2*p-b[2]+b[0]); w=(n1+n2)*p; X=n1*p
    s=perf(w,h,p,r); s=D(s,U(*[circ(X,i*p,r) for i in range(1,6)]))
    s1=op(s,P((0,0),(X,0),(X,h),(0,h)),PathOp.INTERSECTION); s2=op(s,P((X,0),(w,0),(w,h),(X,h)),PathOp.INTERSECTION)
    y=h/2+312
    L1=tf(L1,dx=(X-(a[2]-a[0]))/2-a[0]+2,dy=y); L2=tf(L2,dx=X+(n2*p-(b[2]-b[0]))/2-b[0]-4,dy=y)
    q=tf(word('P',wght=800,opsz=36)[0],s=1.2); qb=q.bounds
    q=tf(q,dx=h/2-(qb[0]+qb[2])/2+16,dy=h/2-(qb[1]+qb[3])/2)
    m=perf(h,h,p,r)
    # favicon: 5 teeth, bigger letter
    fp=perf(1000,1000,200,62); f=tf(word('P',wght=800,opsz=12)[0],s=1.12); fb=f.bounds; f=tf(f,dx=500-(fb[0]+fb[2])/2+14,dy=500-(fb[1]+fb[3])/2)
    return dict(f1=s1,f2=s2,s1=D(s1,L1),s2=D(s2,L2),l1=L1,l2=L2,mark=D(m,q),fm=m,p=q,fav=D(fp,f),favp=f)
def C():
    g=word('Postman',wght=800,opsz=60,track=10)
    body=P((0,-790),(580,-804),(572,-318),(214,-308),(220,0),(8,0))
    flap=P((84,-706),(494,-716),(288,-436))
    rest=[facet(l,14) for l in g[1:]]; dx=580+30-rest[0].bounds[0]
    return dict(p=D(body,flap),flap=flap,rest=tf(U(*rest),dx=dx))
