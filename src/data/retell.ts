/**
 * The three roads share some stops: a hospital, a pump, a market, a blocked bridge, the camp. What
 * happens there is the same (and so are the pictures, which follow each line), but nobody says it in
 * the same words twice: here is how the south and the coast roads tell it. Each row is the line as the
 * north road has it, then the south's, then the coast's; null where a road keeps the first.
 *
 * A row must say what its picture shows and keep to the same facts, and stay about as long to read.
 */
type Row = readonly [north: string, south: string | null, coast: string | null];

const DOG: Row[] = [
  ['Vashi toll plaza. The booths are empty and the barriers are up.', 'Vashi toll plaza. Every barrier is up. For once in its life, the road out of the city is free.', 'The toll plaza at Vashi. Nobody in the booths, nobody in the queue. Only the barriers, all of them up.'],
  ['Papa, stop! There is a dog under the booth. He is all alone.', 'Papa! Under that booth! Something moved. It has ears!', 'Wait, wait, Papa! Somebody left a puppy under the booth!'],
  ['Woof!', 'Woof?', 'Wuff!'],
  ['…Fine. But he sits with you, and he does not chew my seats.', 'One bark at the wrong time and he is walking, Lara. …All right. Hold him tight.', 'We have no food for a dog. …Do not look at me like that. Both of you.'],
  ['His name is Sheru. My little wolf.', 'I am calling him Sheru. He looks like a very small wolf.', 'He says his name is Sheru. He says he is a wolf, only little.'],
];

const HOSPITAL: Row[] = [
  ['Vashi Civil Hospital. Every window is dark except one at the back, where somebody is blinking a torch. Three short, three long, three short.', 'Vashi Civil Hospital, without a light in it. Then, from one window at the back, a torch: three short, three long, three short.', 'The hospital at Vashi should be the brightest building in town. Tonight one window at the back is blinking a torch. Three short, three long, three short.'],
  ['I have dropped a hundred people at that gate. Some of them went in as one and came out as two.', 'Lara was born in a place like this. I drove Tanvi there myself, and I jumped every signal.', 'I know that signal. My uncle worked the ferries. It means somebody has run out of other ideas.'],
  ['A porter’s walkie-talkie comes down from the window on a long bandage, and knocks against the wall.', 'Something comes down from the window on a rope of bandages, turning slowly. It is a walkie-talkie, and it is switched on.', 'A long white bandage unrolls out of the window. Tied to the end of it, tapping on the wall, is a walkie-talkie.'],
  ['Please do not drive away. I am a nurse. I have four newborn babies up here, and air for one more hour.', 'Whoever you are, do not go. I am the night nurse. There are four babies with me, days old, and their oxygen ends in an hour.', 'You stopped. You really stopped. I am a nurse, I have four newborns up here, and I have one hour of oxygen left.'],
  ['How many of them are inside?', 'Who else is in the building?', 'What is between me and you?'],
  ['All of the patients.', 'Everybody who was ever admitted.', 'My whole ward.'],
  ['Papa. Babies.', 'They are smaller than Sheru, Papa.', 'You have to, Papa. They cannot walk yet.'],
  ['There is an ambulance by the door. I will get it started. You get them out.', 'That ambulance by the door has good tyres. Ten minutes and I will have it running. Go, Raj.', 'Look, an ambulance, right by the door. You bring them down. I will make sure it starts.'],
  // Inside (the south road's ward is the other way round).
  ['You are inside? Thank God. Whisper, please. They wake up if you shout.', 'I can hear your shoes. Softer, please. It is noise that wakes them.', 'Is that you on the stairs? Speak low. They sleep until somebody shouts.'],
  ['The ward keys are at the front desk. Sister Mary always hung them on the right.', 'You need the ward keys. Look at the front desk, on the left side. Matron was very strict about her hook.', 'The ward is locked. I locked it. The keys are at the front desk, on the right, under the visitors’ book.'],
  ['Walk between the beds. Do not touch the ones who are standing up.', 'Keep to the middle, between the beds. If one of them is on its feet, go round it.', 'There is room between the beds, if you are careful. Do not brush against anyone who is standing.'],
  ['How many patients did you have?', 'How full was the ward?', 'How many beds are there?'],
  ['Forty. And eleven doctors.', 'Forty beds, forty patients. And the eleven doctors who would not go home.', 'Forty. We put the doctors on the floor, when it was their turn. There were eleven.'],
  ['Someone has tucked them all in. Neatly.', 'The blankets are folded at the corners. Every single one.', 'There is a glass of water by every bed. Fresh ones.'],
  ['That was me. The first night. I thought it was a fever.', 'I made those beds. On the first night we still thought they would wake up better.', 'I did my round. What else should I do? It was only a fever, the first night.'],
  ['I can see your torch under my door. I am behind it, with the babies.', 'There is a light under my door. Please let that be you.', 'That is your torch, under the door? Then we are only one wall apart, all six of us.'],
  ['Four newborns, in incubators. One cylinder between them, and it is nearly empty.', 'They are in incubators, four of them, sharing one oxygen cylinder. I am watching the needle fall.', 'One cylinder for four incubators. I have been turning it down a little every hour.'],
  ['Full ones are in the stores, on the left. The plant room is on the right.', 'There are full cylinders in the stores, on your right. Take them to the plant room, on the left.', 'The stores are on your left, and there are full ones inside. The plant room is across the passage, on the right.'],
  ['One. How old are they?', 'That is one. Do they have names?', 'One down. What are they like?'],
  ['Three days. The smallest one has a grip like a wrestler.', 'Bed one to bed four, so far. They are three days old. The smallest one will not let go of my finger.', 'Three days old, and already they have opinions. The smallest one shouts at me.'],
  ['Left valve, then right, slowly. It will hiss. It hisses very loudly. I am sorry.', 'Open both valves, a little at a time. The whole building will hear it hiss. I cannot help that.', 'Two valves. Slowly, or the pipe will scream. It will scream a little anyway. Get ready.'],
  ['They are breathing. All four. Give me one minute to wrap them up.', 'Pink. All four of them are pink again! I need one minute to get them into one cot.', 'It is coming through! Oh, listen to them breathe. One minute, I am wrapping them up.'],
  ['The ward is getting out of bed.', 'I count forty beds, and all of them are empty now.', 'Sister, your patients are up.'],
  ['The lights… That is Dr Bhide. He operated for two days without sleeping. Then he was bitten.', 'Somebody has put the lights on… No. It is Dr Bhide. He was our surgeon. He was bitten holding a child’s hand.', 'He always switches on the lights before his round. That is Dr Bhide, our surgeon. That was him.'],
  ['All four in one cot. They are asleep. Can you believe it? Asleep.', 'One cot, four babies, and not a sound out of them. They have slept through the end of the world.', 'Look at them, all in one cot like this. The noise you made, and nobody even sneezed.'],
  ['Stay behind me. If I stop, you stop.', 'Walk where I walk, sister. We are not running unless I run.', 'Keep one hand on my bag. If you lose it, call out.'],
  // Out by the ambulance.
  ['Four newborns lie side by side in one cot, like loaves of bread. Lara counts them twice.', 'One cot, and four very small faces in a row. Lara says good evening to each of them.', 'The four of them fill one cot, with a little room left at the end. Lara measures it with her hand.'],
  ['Latha. Staff nurse, night shift. It has been a very long night shift.', 'My name is Latha. My shift finished on Tuesday. Nobody came to take over.', 'I am Latha. I was only covering this shift for a friend. I hope that she is all right.'],
  ['The ambulance runs, but the tank is nearly dry. And you should not go back through the city.', 'She starts, and she stops, and I cannot do much about the smell. But there is hardly any diesel in her. Do not take her back into the city.', 'It is running. There is no fuel in it to speak of, and the city is behind you now. Do not turn round.'],
  ['Then I will drive the way you are driving. I have only ever driven a scooter. Do not tell the babies.', 'I will follow your road, then. How different can it be from a scooter? No, please do not answer that.', 'Your way is as good as any. I passed my driving test last month. The second time.'],
  ['With this I can drive all night. If one of them is a boy, I will teach him to be like you.', 'You need this yourself, and you are giving it to me. I will tell them about it, when they are old enough to listen.', 'That will take me to the morning, and a bit further. One of these boys is going to be called after you.'],
  ['Two of them are boys. I looked. Drive carefully, sister.', 'Two boys and two girls. Tell all four of them. And drive carefully, sister.', 'There are two boys to choose from. I looked. Go carefully, sister.'],
  ['Ask for Major Kavita. Say that Raj sent you. If nobody answers, keep asking.', 'This is the army’s channel. There is a Major Kavita on it. Say my name to her, and do not stop calling until she answers.', 'Major Kavita, on this channel. Tell her a taxi driver called Raj gave it to you. Call every hour.'],
  ['I have been asking for two nights. I am very good at it now.', 'Two nights I have been calling, and you were the first one who came. I can call for two more.', 'Every hour. Like a feed. That I can do.'],
];

const FIRST_BLOCK: Row[] = [
  ['With two jacks and the winch I can make us one lane. Just one.', 'I can pull these apart. I need two jacks, the winch, and nobody asking me how long it will take.', 'It is like the market on a Sunday, only nobody is shouting. Two jacks and the winch, Raj, and I will make us a gap.'],
  ['One is all I need.', 'How long will it… Two jacks. Right.', 'I have squeezed a taxi through smaller ones.'],
  ['Hook on low, by the axle. Then crank until it moves.', 'Put the hook round the axle, not the bumper. The bumper will only come off in your hand.', 'Low down, on the axle. Then turn the handle, and keep turning when it groans.'],
  ['That is one! Two more like that.', 'It moved! That is one. I want two more.', 'One out of the way. Two to go.'],
  ['There is a baby seat in this one. Empty. Thank God, empty.', 'This one still has its shopping in it. Milk, bread, birthday candles.', 'Wedding cards, all over the back seat. The date on them is tomorrow.'],
  ['That is our lane. Come back, Raj.', 'There, the SUV will fit through that. Leave the rest, and come back.', 'Wide enough. I would not try it with a bus. Come on, Raj, back to me.'],
  ['Bhai! Here! Between the lorries!', 'Over here! Behind the lorry! Please, I am not one of them!', 'Dada! Down here, between the lorries! Don’t leave!'],
  ['My brother’s car is on your side of the jam. I cannot run on this leg.', 'My brother is waiting in his car, on your side of all this. I have done something to my leg. I cannot run.', 'I can see my brother’s car from here, and I can’t get to it. It is my leg. I can walk, if you do the rest.'],
  ['Papa! The big one is getting up!', 'Papa, behind you! That big one was only sleeping!', 'The really big one, Papa! It is standing up!'],
];

const PUMP: Row[] = [
  ['Stop there, SUV. This pump belongs to me now. Vikram Kale. Ask anyone from here to the docks.', 'That is close enough, SUV. This is a private pump, since yesterday. My name is Vikram Kale, and those are my boys.', 'Hands where I can see them, SUV. You are at Vikram Kale’s pump. It has been mine for two whole days.'],
  ['We only need enough diesel to reach the camp. I have my wife and a little girl with me.', 'Two cans, and we are gone. I am a taxi driver. That is my wife, and that is my daughter.', 'We are not here to take it from you. We need two cans of diesel. There is a child in the car.'],
  ['Everybody has a little girl. Fuel costs. Everything costs now.', 'A daughter. You think that is a discount? This is a shop. Buy something.', 'There is always a child in the car. Then they drive off with my diesel. So now, everybody pays.'],
  ['Raj, the pumps have no power anyway. Whatever they have is in those cans.', 'Look at the pumps, Raj. They are dead. He is only selling what is in those cans.', 'He has no power here. The pumps are off. All that he really has is those few cans.'],
  ['A man who pays. I remember men who pay. Fill up and go.', 'You see, boys? A customer. That is how business is done. I will know you again, SUV.', 'Money. I had forgotten what it looks like. Go on, fill her up. I do not forget a man who pays.'],
  ['He waved at Sheru, Papa. Bad men don’t wave at dogs.', 'He gave Sheru a biscuit when he thought nobody was looking.', 'He said “good dog” to Sheru, Papa. He whispered it.'],
  ['The army. Of course. Then search the station yourself and be quick, before your army arrives.', 'The army! Then you will not need my cans, will you? Go and pump your own. My boys and I will sit here and watch the road for them.', 'Is that so? Then I will not stand in the army’s way. Help yourself. There is plenty in the ground, if you can get it up.'],
  ['He knows you lied. He just wants us to go in there first. Listen, Raj. Something is moving in the shop.', 'He did not believe one word. He wants to see what happens to us. There is something in that shop, Raj. It walked past the window.', 'That was too easy. He is sending us in there because he is afraid to go himself. Listen. Something is scratching behind that shutter.'],
  ['Raj stands on the throttle. The men scatter, the pickup’s mirror goes flying, and the shotgun fires into the sky.', 'Raj puts his foot down. Somebody shouts, somebody jumps, a wing mirror spins away across the concrete, and a shotgun goes off at the clouds.', 'The SUV leaps forward. Kale’s men dive left and right, the pickup loses its mirror, and a shotgun goes off at nothing at all.'],
  ['You will remember my face, SUV!', 'That was my mirror! I will find you, SUV!', 'I know your number plate, SUV! I know it!'],
  ['And every one of the dead heard that. The cans are still inside. Go!', 'That gun has woken half the district. We still need those cans. Quickly, Raj!', 'They heard that all the way to the river. Get the cans and get out!'],
  ['The underground tank is still half full. I can see the dipstick from here.', 'There is diesel under our feet, Raj. Half a tank of it. It only wants bringing up.', 'I put the dipstick down. It came up wet. There is enough in the ground for fifty cars.'],
  ['Then I need something to put it in.', 'Bringing it up in what? My hands?', 'Then all I need is something to carry it in.'],
  ['There is a generator behind the shop. One good crank and the pumps wake up.', 'I can see a generator at the back of the shop. If that runs, the pumps run.', 'They must have had power cuts here every day. There will be a generator. Behind the shop, look.'],
  ['And the bad people wake up too?', 'Is it a loud one, Papa?', 'Will it wake them all up?'],
  ['It is running! Slowly. Do not leave the hose.', 'The pump has power! Keep your hand on that hose. It will come in spits at first.', 'Listen to that, it works! Stay on the hose, Raj. If you let go, it stops.'],
  ['Twenty litres. Come on, come on…', 'Ten… twelve… I have never watched a meter this hard in my life.', 'Come on. I have waited behind lorries that were faster than this.'],
  ['Bring them both. I have the cap off.', 'I am at the tank with a funnel. One can, then the other.', 'The cap is off, and I am ready. Bring me both of them.'],
  ['One. Go back for the other, quick!', 'That is the first one in. Now the other. Run!', 'She is drinking it. One more, Raj, quick!'],
  ['That will take us over the ghat.', 'Good. That is the ghat, and a little over.', 'That is enough for the hills. Now drive.'],
];

const TOP_OF_THE_GHAT: Row[] = [
  ['At the top of the ghat, the fog lifts for a moment. Lara is coughing.', 'The road comes out above the clouds. It is very quiet up here, and in the quiet, Lara is coughing.', 'Khed is somewhere below, under the mist. Lara has been coughing since the last bend.'],
  ['Papa… only one puff left in my inhaler.', 'It is nearly finished, Papa. I shook it. There is one left.', 'I saved the last puff, Papa. I was being careful.'],
  ['We will find more at the next town. I promise.', 'Then the next chemist we see, I will bring you the whole shelf.', 'You did very well. Keep it for when you need it. I am going to find you a new one.'],
  ['And the SUV needs work. I heard the engine knock on every bend.', 'She is not the only one who is short of breath. This engine has been wheezing since Khopoli.', 'And I have to look under this bonnet. Something in there was knocking all the way up.'],
  ['Can you fit a bigger ram bar?', 'I was thinking. Something heavier on the front?', 'Can you do anything about the front? I am tired of seeing them come over the bonnet.'],
  ['I can fit anything, if you can pay for it.', 'I can weld a temple to the front, if you bring me the iron.', 'Bring me scrap, and I will build you a ship.'],
];

const MARKET: Row[] = [
  ['Pharmacy shelves are always at the back.', 'The chemist’s counter will be right at the back. They make you walk past the sweets.', 'I used to shop in one like this. Medicines are at the far end.'],
  ['Some of them are asleep in the aisles. I will go softly.', 'There are people standing in the aisles. They are not shopping. I will be quiet.', 'I can see six of them from here, just standing. If I am slow, they will stay that way.'],
  ['The blue ones, Papa. Please.', 'It is the blue kind, Papa. Not the brown kind.', 'Mine are blue, Papa. Like the sea.'],
  ['Hello? Is somebody there? The door is electric. I cannot open it!', 'Who is that? Please, I am locked in! The door will not open without the power!', 'Is that a person? A real one? I am behind the store room door! It only works on electricity!'],
  ['Hold on. I will find the switch.', 'Stay away from the door. I am going to get you some power.', 'A real one, yes. Give me a minute. I will find the mains.'],
  ['Raj! The whole shop just lit up. I can see them from here!', 'Raj, every light in the place has come on! And they are all looking at you!', 'You have lit it up like Diwali! They are moving, Raj, all of them!'],
  ['Two days I have been in there. I only came for the night shift.', 'I ate forty packets of biscuits in there. I never want to see another biscuit. I am Sana.', 'I went in to count the soap. That was two days ago. I am Sana. Thank you.'],
  ['We keep fuel for the generator on the shelves. Take it. Nobody is counting.', 'There is a can of fuel on the shelf, for the generator. Take it. I am the only staff left, and I say yes.', 'If you need fuel, we keep some on the shelves, for the power cuts. It is on the house.'],
  ['The shutter! It fell when the power came back.', 'The way out! The shutter came down with the power!', 'It has shut us in! The shutter came down when the lights came on!'],
  ['That is Mr Shetty. The manager. He was always the last to leave.', 'No… That is our manager, Mr Shetty. He told us all to go home. He said he would lock up.', 'Mr Shetty? Sir? …He was the manager. He stayed to look for me.'],
  ['Go, bhaiya. My father comes with the milk van at first light. I will wait on the roof.', 'You go on. My father brings the milk here every morning. If there is a morning, he will be in it. I will watch for his van from the roof.', 'I am not coming, bhaiya. I know my father. He will come for me in the milk van, and he will look on the roof first.'],
];

const TEA_STOP: Row[] = [
  ['A highway dhaba near Shirwal. The lights still run on a generator. Nobody is inside.', 'A truckers’ dhaba outside Shirwal, with its lights on and its generator running. Every chair is empty.', null],
  ['A highway dhaba near Rajapur. The lights still run on a generator. Nobody is inside.', null, 'A fish-thali place on the road to Rajapur. The generator is humming, the lights are on, and there is nobody there at all.'],
  ['The chai is still warm in the pot. They left in a hurry.', 'Feel this pot. It is warm. Somebody was pouring this when they ran.', 'There is tea in the pot, and it has not even gone cold. We missed them by an hour.'],
  ['Papa, can Sheru have the biscuits? He is so hungry.', 'Sheru has found biscuits. Can he keep them? He has already kept one.', 'Is it stealing if a dog does it? Because Sheru wants the biscuits, Papa.'],
  ['Ten minutes. Eat something. Then we drive.', 'Everybody eats. Everybody goes to the toilet. In ten minutes I am starting the engine.', 'Leave some money on the counter, and give him two. We can stop for ten minutes.'],
  ['There is a drum of diesel behind the kitchen.', 'Raj, come round the back of the kitchen. They have left a whole drum of diesel.', 'That generator must drink something. Yes. There is a drum of diesel behind the kitchen.'],
  ['Full enough to reach the next town.', 'That will see us through the hills, and out on the other side.', 'Good. One less thing to lie awake about.'],
  ['I wrote them a note: “Head for the camp. Good luck. Lara and Sheru.”', 'I left a note on the drum: “This is for you. We are going to the camp. You come too. Lara and Sheru.”', 'I made a note for them: “Take the diesel. Go to the camp. We will be there. Love, Lara and Sheru.”'],
];

const SILENCE: Row[] = [
  ['Major Kavita, come in. Major? This is Raj, the driver. Come in.', 'Major, this is Raj. The taxi driver with the opinions. Are you there?', 'Kavita madam? Major? It is Raj, on the coast road. Say something.'],
  ['…shhhhhhh…', '…kkkhhhhh…', '…shhhh… shhhhhh…'],
  ['Nothing since this morning. Not even the recorded message.', 'I have been listening all afternoon. Even the recording has stopped.', 'There was a message at six, and at nine. After that, only the sea.'],
  ['Is the camp still there?', 'Did they go somewhere else, Papa?', 'Maybe she is asleep?'],
  ['Papa, did Sheru really shine? Like a real wolf?', 'I did not dream it, did I? Sheru was gold all over.', 'Papa, you saw it too. Sheru was glowing. Mumma says that I was tired.'],
  ['He did. I have asked him about it. He is not saying.', 'You did not dream it. I was there, and I was wide awake, and I have no idea what I saw.', 'I saw it. I am telling everyone it was the headlights.'],
  ['The camp is there. It has to be. We drive through the night.', 'A camp does not get up and walk away. Their radio is broken, that is all. We keep driving.', 'Radios break. Fences don’t, not in one day. We will be there tomorrow. We drive tonight.'],
  ['Past the next town the highway splits. The old state road cuts an hour off, but nobody has driven it since the sirens.', 'There are two ways on from here. The old road is an hour shorter, but I do not see one tyre mark on it.', 'Look at the map. The old coast road saves us an hour. Nobody has come back along it to say what it is like.'],
  ['An hour is an hour. Hold on to something.', 'We take the hour. Belts on, everybody. Sheru too.', 'An hour less in the dark. I will take that. Hold tight.'],
  ['Slow and sure. Lara, try to sleep.', 'Good. I want to see what is coming. Lie down, Lara, it will be a long one.', 'The long way, then, where there is room to turn. Close your eyes, Lara.'],
];

const KALE_AGAIN: Row[] = [
  ['The customer! I said I remember men who pay. Look, we even kept the road warm for you.', 'My favourite customer! You see, boys, I told you that he would come this way. The road is yours, more or less.', 'You again! The one who pays. Come, come. For you, there is a special price.'],
  ['The man with the army behind him. Funny. No army came. Nobody is coming, driver.', 'I waited for that army of yours, driver. I waited all day. I even shaved.', 'Ah, the army. Did they lose their way? It has been two days, driver. They are not coming, are they?'],
  ['You. Sandeep still can’t lift his arm. Give me one reason not to let them have you.', 'I said that I would find you. One of my boys has a broken arm, thanks to you. Talk quickly.', 'That is the car, and that is the man. You nearly killed Sandeep. Tell me why I should let you pass.'],
  ['Because we are all going the same way, Kale. Away from the dead.', 'Because there are five of you, Kale, and thousands of them. You cannot shoot the whole road.', 'You want a reason? Look behind you. That is what we should both be running from.'],
  ['You knew this road before, didn’t you? You are not from out here.', 'You did not learn to talk like that out here. You are from Mumbai, like me.', 'I have driven men like you home at five in the morning. You are from the docks.'],
  ['Docks. Twenty years of night shifts at the container yard. I unloaded the ship that started this.', 'The docks, driver. Twenty years on the night shift. I was there when the ship came in. I took the boxes off it myself.', 'Twenty years, nights, in the container yard. You want to know where all this came from? I carried it down the gangway.'],
  ['MV Nerina. Hold 4. Men in white suits paid us triple to carry the cold boxes and not read the labels. Three days later my whole shift was burning up.', 'The Nerina. Hold 4. There were cold boxes, and men in white suits, and three times our wages to keep our mouths shut. In three days, all my friends had the fever.', 'The ship was called the Nerina. They opened Hold 4 for us, and stood back. White suits, triple pay, no questions. Three days later I was the only one on my shift who could stand.'],
  ['And you never told anyone?', 'And you said nothing? To anyone?', 'You knew. All this time, you knew.'],
  ['Who would I tell? The men in white suits? They were gone before the first siren.', 'I went to tell them. The office was empty. The men in the white suits had left before the first siren.', 'I knew that my friends were dying. By then the white suits had packed up and gone, long before any siren.'],
  ['A camp. With a fence and a doctor and rules.', 'A camp. They will want us to queue for things.', 'A roof and a doctor. And somebody telling me what time to go to bed.'],
  ['…My boys tow the wrecks for you. Then we follow your lights. If they shut the gate on us, it is on your head, driver.', '…Boys! Put the guns down and get the tow rope. We are going with the taxi driver. If this is a trick, you will hear from me.', '…All right. We will clear the road, and then we stay behind your tail lights. You had better be right about this gate.'],
  ['They won’t shut it. Not if Raj is standing in it.', 'It is no trick. He is terrible at them.', 'He will hold it open himself, if he has to. I know him.'],
  ['Business. Good. Five minutes and the road is yours.', 'Good, clean business. Give my boys five minutes with the tow rope.', 'You are an honest man. It will cost you everything, one day. Five minutes, and you can go.'],
  ['Proud man. Go on then, the jacks are in the wrecks. We will watch.', 'No money, no tow. The jacks are in the wrecks, if you want them. We have brought chairs.', 'Then you do it by hand, like everybody else. There are jacks in the wrecks. Mind your back.'],
  ['Papa, why does nobody help each other any more?', 'They have a rope and everything, Papa. Why don’t they just help?', 'We would help them. Wouldn’t we, Papa?'],
  ['Forty for the mirror, and the road is yours. Now we are even, SUV.', 'For my mirror. Good. I liked that mirror. Now we do not owe each other anything.', 'Forty. That will buy me a mirror, and Sandeep a drink. Go. We are square.'],
  ['Go on. My boys want to see you sweat.', 'You broke my pickup. You can clear your own road.', 'Not one finger, boys. Let him do it alone.'],
  // Between the sleepers.
  ['There must be fifty of them up here. All standing still.', 'Look at them all. Fifty, sixty. Nobody is moving. It is like a photograph.', 'They are all just standing there in the dark, Raj. I stopped counting at fifty.'],
  ['Then I will not wake them. Engine off. Lights off.', 'Then nobody makes a noise. Switch everything off.', 'No engine, no lamps, no talking. I will go on foot.'],
  ['Walk on your toes, Papa.', 'Take off your shoes, Papa. That is what I do.', 'Be a cat, Papa.'],
  ['They sleep standing up. Like horses.', 'This one is swaying a little. Like people on the last train.', 'Close up, you can hear them. It is almost like breathing.'],
  ['One of them is still holding a tiffin box.', 'That one has his office pass round his neck. He was on his way home.', 'This one still has her helmet on. She did everything right.'],
  ['This is the lorry. The key is still in it.', 'Here is the lorry. He left the key in for us.', 'The lorry, and the key is hanging in it. All right.'],
  ['If this horn sticks, every one of them will come to it.', 'I am going to jam this horn. They will all go to the noise, and not to us.', 'They like a noise. I will give them one. If I wedge the horn, they will all come here.'],
  ['And you will be next to it. Have you thought about that part?', 'And where will you be standing when they get there?', 'You do know that you are in there with the horn?'],
  ['It worked. Go, go, go.', 'They are coming, all of them. Now I run.', 'That did it. Now, move your feet, Raj.'],
  ['One. Do not look at them. Look at the hook.', 'That is one. Keep your eyes on the winch. I will keep mine on them.', 'One is clear. Do not turn round. I will tell you if you need to.'],
  ['That is wide enough!', 'We will fit through that!', 'I can get her through there!'],
  ['The horn stopped. Raj, the horn stopped!', 'Listen. No horn. Raj, they can hear us again!', 'It has gone quiet. Raj, run, the horn has died!'],
];

const NIGHT_DRIVE: Row[] = [
  ['Past Kagal, deep in the night.', 'Kagal is behind them, and there is not one lamp ahead.', null],
  ['Past Margao, deep in the night.', null, 'Somewhere south of Margao, long after midnight.'],
  ['Lara is asleep with her head on Sheru.', 'In the back, Lara has fallen asleep on Sheru. Sheru has not moved for an hour.', 'Lara is sleeping, with Sheru for a pillow.'],
  ['Raj, you have not slept in two days.', 'That is the third time you have yawned since the last milestone.', 'Let me drive for a while. When did you last close your eyes?'],
  ['After the gate. I will sleep for a week after the gate.', 'A taxi driver does not yawn. He takes deep breaths. I will sleep at the camp.', 'On Sunday, I think. I will do it again when we are inside that gate.'],
  ['That short cut took the paint off both sides, Raj.', 'I am still finding branches in the engine from that short cut of yours.', 'I will say one thing for your short cut. We are never taking it again.'],
  ['And bought us an hour. We will need it.', 'It saved us an hour. You can have the branches.', 'We are an hour closer. I would do it again.'],
  ['The long way was the right way. Look how many of them are out tonight.', 'I am glad that we stayed on the wide road. Look at the fields. They are everywhere tonight.', 'Imagine meeting that many on the old road. We did right to take the long way.'],
  ['A car behind them flashes its lights, twice, and pulls out to overtake.', 'Headlights in the mirror. They blink twice, politely, and a car comes up alongside.', 'There is another car on the road. It flashes them, two times, and draws level.'],
  ['Taped inside its windscreen is a sheet of paper in a child’s handwriting.', 'There is a page from an exercise book stuck inside its windscreen, in big, careful letters.', 'Somebody has taped a piece of paper to the inside of its windscreen. The letters are all different sizes.'],
  ['Lara wakes up and presses her face to the glass.', 'Lara sits up, looks out, and flattens her nose against the window.', 'The light wakes Lara. She puts both hands and her face against the glass.'],
  ['Papa, that is my note! They found the diesel!', 'I wrote that! Papa, they have got my note! It worked!', 'That is my writing! They took the diesel, Papa, they are going to the camp!'],
  ['Grrr… WOOF! WOOF!', 'Rrrrr… WOOF!', 'Grrrrr… WOOF! WOOF! WOOF!'],
  ['Headlights on the road… no. Those are eyes. A whole crowd of them. Drive!', 'Is that a town? It is moving. Raj, those are not lamps, they are eyes! Go, go!', 'Something is shining on the road, down there. Raj… it is them. It is hundreds of them. Do not stop!'],
];

const GATES: Row[] = [
  ['Camp Ghataprabha. The gate is shut. The floodlights are dark. Hundreds of them are pressed against the fence.', 'Camp Ghataprabha, at last. There is not one light on in it. All along the fence, hundreds of them are leaning on the wire.', null],
  ['Naval Camp Kali. The gate is shut. The floodlights are dark. Hundreds of them are pressed against the fence.', null, 'Naval Camp Kali, and beyond it, the sea. The gate is shut, the lamps are out, and hundreds of them stand along the fence.'],
  ['Raj…? I see your headlights from the tower. The generator is down. No power, no radio, no gate.', 'Is that a taxi driver, or am I dreaming? I am up on the tower, Raj. We lost the generator. I cannot open the gate for you.', 'Headlights. I told them that you would come. Raj, I am on the tower, and I have no power. No lights, no gate, nothing but this hand radio.'],
  ['Three spare parts are in the supply crates in the yard. Bring them to the generator by the gate. Hurry.', 'We have the parts to mend it, three of them, in the crates out in the yard. My people cannot reach them. Perhaps you can.', 'There are crates in the yard that we never got inside. The three parts I need are in them. The generator is next to the gate.'],
  ['I will fit them. You keep them off me.', 'If you find them, I can fit them. I only need my back covered.', 'A generator is only an engine that stays at home. Bring me the parts.'],
  ['Fuel pump, belt, regulator. They are in the crates we could not bring in.', 'You are looking for a fuel pump, a belt and a regulator. Try every crate.', 'A belt, a fuel pump, and a regulator the size of a lunch box. They are in those crates.'],
  ['I am at the generator. Bring them to me one by one or all at once, I do not care. Just come back.', 'I am at the generator, and I have the cover off. Whatever you find, bring it straight here.', 'I will be here by the generator with my hands full. Shout before you run up behind me.'],
  ['The starter battery is gone too. There is an army truck on the left. Take its heart out.', 'Somebody has had the battery out of this. I need another. Try that army truck, on the left.', 'There is no battery. There is always something. The army truck on the left will have a good one.'],
  ['One minute. Do not let anything touch me.', 'I need one minute. I am not going to look up, Raj. I am trusting you.', 'It is all in. Now I have to join it up. Keep them away for one minute.'],
  ['Tower to yard. More coming from the tree line, driver. A lot more.', 'Raj, look at the trees. They have heard you. I cannot count them from here.', 'This is the tower. The trees are moving, and there is no wind. Get ready.'],
  ['Papa, on your left! On your left!', 'Left, Papa! The left!', 'Papa! That side! No, left!'],
  ['That one was my gatekeeper. Subedar Rane. Nineteen years.', 'I know that one. That is Subedar Rane. He has opened this gate every morning for nineteen years.', 'Oh, no. That is Rane. Nineteen years he looked after this gate. He went out to close it.'],
  ['Do it quickly, driver. Please.', 'Let him rest, Raj. He has earned it.', 'He would not want to be seen like this. Be quick.'],
  ['Now, Raj! Turn it! Turn it!', 'It is ready! Crank it, Raj, with everything you have!', 'Done! Turn the handle! Harder!'],
];

const INSIDE: Row[] = [
  ['Morning at Camp Ghataprabha. Rows of tents, smoke from the mess, children queueing for milk. Outside the wire, the dead still stand and wait.', 'Daylight, and Camp Ghataprabha turns out to be a small town made of canvas. There is a queue for milk. Beyond the wire, the dead are queueing too.', null],
  ['Morning at Naval Camp Kali. Rows of tents, smoke from the mess, children queueing for milk. Outside the wire, the dead still stand and wait.', null, 'Morning at Naval Camp Kali. Somebody is frying onions, and children are lining up with tin cups. On the far side of the wire, nobody has gone home.'],
  ['Raj. Finally a face to go with the voice. Sleep, eat, and then come to the notice board by the mess tent.', 'So that is what you look like. I had imagined a moustache. Get some food, and some sleep. After that, look at the notice board by the mess tent.', 'You are shorter than your voice, Raj. Welcome. Eat first, and sleep. Then find me by the notice board, next to the mess tent.'],
  ['Major, three nights before the sirens I drove a dock worker to hospital. He was burning up. Was it the ship?', 'There is something I must ask, Major. Three nights before it began, I had a dock worker in my taxi, hot as a stove. He kept talking about a ship.', 'Major, before any of this, I took a man from the docks to hospital. Three nights before the sirens. He was on fire. Was he the first?'],
  ['You saw it too. A cargo ship came in that night. We sealed the port three days too late.', 'He was right to talk about it. It was a cargo ship. By the time somebody closed the port, it had been in for three days.', 'One of the first. They had been unloading a cargo ship. We shut the port, but we were three days late.'],
  ['Its papers say it sailed from a port that stopped answering the radio a month ago. Somebody knew, Raj. One day we find out who.', 'I have seen its papers. They name a port that nobody has been able to raise for a month. That is not bad luck, Raj. Somebody sent it.', 'On paper, it came from a port that went silent a month before. You do not load a ship in a dead port. Somebody arranged that.'],
  ['Maybe sooner than you think, Major. We picked things up on the road.', 'Then you should look at this, Major. We have been collecting things.', 'We may be able to help you there. Tanvi, show her what we found.'],
  ['Hold 4. Cold boxes. Men who left before the sirens. This was not an accident, Raj. It was a delivery.', 'So. Hold 4, kept cold, and the people who paid for it gone before it started. Nobody dropped this, Raj. Somebody posted it.', 'Put it together, and it is a parcel. It was packed, it was paid for, it was signed for. This was never an accident.'],
  ['I am sending all of it to Command tonight. You did more on that road than drive.', 'Command will have this tonight, if I have to read it to them twice. Thank you. Both of you.', 'This goes to Command tonight, every page. You could have driven past all of it. You did not.'],
  ['One more thing. My man in the tower swears your dog was on fire last night. Gold fire. I told him to get some sleep.', 'Also, one of my sentries has asked me for leave. He says that your dog shone like a lamp last night.', 'And, Raj, two of my men say that your dog was made of gold last night. Neither of them had been drinking. I checked.'],
  ['That was not fire. That is just my little wolf.', 'He does that when he is brave. He is my little wolf.', 'It is not gold. It is Sheru. He is a little wolf inside.'],
  ['Everyone inside this fence works. Two jobs cannot wait: the fence lights, and the north fence after that.', 'We all earn our dinner here. I have two jobs that will not keep. First, the fence lights. Then, the north fence.', 'There are no guests here, I am afraid, only crew. Two things come first: the lights on the fence, and after that, the north fence.'],
  ['And the rest of the board? Half the camp needs help with something.', 'And all these other notes? Somebody has lost a son. Somebody has lost a goat.', 'That board is full. Does nobody take these down?'],
  ['Then we help. We are not going anywhere tonight.', 'We can do some of those too. For once, I am not in a hurry.', 'We will take a few. I am used to people telling me where to go.'],
];

const SIREN: Row[] = [
  ['The last night of the week. At ten past eleven, a siren starts up on the far side of the fence, and does not stop.', 'It is ten past eleven, and the whole camp is asleep. Then, out beyond the fence, a siren begins, and it goes on, and on.', 'Ten past eleven at night. Over the sound of the sea comes another sound: a siren, out past the fence, that will not stop.'],
  ['That is not one of ours. It is bolted to the roof of a white lorry, out on the highway, with the engine running and nobody in it.', 'I sent a man up the tower with glasses. There is a white lorry on the highway, its engine running, and that thing is on its roof. Nobody is in it.', 'None of my sirens sound like that. It is on a lorry, Raj. A white one, parked on the highway with its engine on. The cab is empty.'],
  ['Then somebody parked it there.', 'Lorries do not drive themselves.', 'An empty lorry does not switch itself on.'],
  ['Somebody did. And everything that is dead between here and the hills is walking to it. Past it, there is only us.', 'No. And the dead are coming to it from every village this side of the hills. When they get there, the next thing they will see is us.', 'It is calling them. From here to the hills, every one of them is walking to that noise, and we are right behind it.'],
  ['Kale said the men in the white suits were gone before the first siren.', 'White suits, and now a white lorry. Kale said that they left before the first siren.', 'Kale told us about the men in white suits. He said that they had gone.'],
  ['Perhaps they only went far enough to watch.', 'They left the city. I do not think that they left.', 'Gone from the docks, perhaps. You can see a long way from a highway.'],
  ['I have eleven soldiers and one gate. I cannot send even one of them out there.', 'I have eleven rifles for the whole fence. If I send one out, I have a hole.', 'Eleven soldiers, Raj. That is all I have, and I need every one of them on the wire.'],
  ['You need somebody who drives at night for a living.', 'You need a night driver, then. There is one standing in front of you.', 'I have never had a fare I liked less. But it is on my way.'],
  ['He means both of us. Do not make that face, Raj. Who is going to keep the engine running?', 'Two. There are two of us standing here. You do not even know how to start her when she is cold, Raj.', 'Our way. If you stop the engine, she may not start again. I am coming, Raj.'],
  ['Lara, go to Dr Farah’s tent with Sheru, and get under the bed. We will be back before you have counted to three thousand.', 'Lara, take Sheru to Dr Farah. Get right under the bed, both of you, and count to three thousand. We will be back before you finish.', 'You are going to Dr Farah, Lara, under the bed, with Sheru. I want you to count to three thousand for me. Slowly.'],
  ['Promise?', 'Really before?', 'And then you will be back?'],
  ['Promise.', 'Really before.', 'And then we will be back.'],
  ['One. Two. Three.', 'One. Two. Sheru, listen. Three.', 'One… two… three…'],
  // At the lorry.
  ['Engine running, lights off. I can see you, Raj. I can see all of them.', 'I am keeping her running. I can see you from here. I wish that I could not see the rest.', 'No lights, and the engine as low as she will go. You are not alone out there, Raj. Go.'],
  ['They are standing round it like people waiting for a train.', 'Look at that. It is like the crowd outside a cinema.', 'They stand there with their faces up. Like people in a temple.'],
  ['Not one of them has turned its head.', 'I walked right past one. It did not even blink.', 'As long as that thing is screaming, I am not here.'],
  ['Fresh tyre marks. This lorry came here tonight.', 'These tracks are still wet. It has not been here three hours.', 'The grass is only just flattened. They drove it here after dark.'],
  ['Three chairs. Three cups. The tea is still warm.', 'They had a table. Three chairs, three cups. This tea is still warm.', 'Somebody has been sitting here. Three of them, with tea. It has not gone cold.'],
  ['“Station three, this is Control. Report, please. What is the time to failure?”', '“Control to station three. We are waiting for your figure. Time to failure, please.”', '“Station three, Control. You are late with your report. Time to failure?”'],
  ['The chairs are all facing our camp.', 'They did not put these chairs to look at the lorry. They put them to look at us.', 'You can see the camp from every chair. The whole of it.'],
  ['They are not asking if we are alive. They are asking how long it takes.', 'Failure. That is what they call us dying.', 'That voice is not worried. It is filling in a form.'],
  ['Whatever that radio is, leave it. Cut the siren and come back to me.', 'Raj, come away from that. The siren. Cut the siren, and come back.', 'Do not answer it. Stop that noise, Raj, and come back to me.'],
  ['Three batteries. Somebody did not want this to be easy.', 'It has three batteries, wired one behind the other. They thought about this.', 'One battery would be plenty. They have used three, so that nobody stops it quickly.'],
  ['One. I could have touched his sleeve.', 'That is one. He was close enough to tap me on the shoulder.', 'One is off. I had to say excuse me to get past.'],
  ['When it stops, they will have nothing left to listen to. Only me.', 'One more, and it will go quiet. Then the only thing to hear is my own two feet.', 'This is the last one. After this, I am the loudest thing on the road.'],
  ['…Quiet.', '…There.', '…Listen to that.'],
  ['Raj. Raj, they have all turned round.', 'Do not move. Raj, they are all looking at you.', 'Raj, get out of there. Every one of them has turned round.'],
  ['The big one was in the cab. He still has his seat belt on.', 'There was one in the cab after all. He has brought the seat belt with him.', 'The driver. So there was a driver. They left him in his seat.'],
  ['Bandages. Plasma. Adrenaline. They had all this in here, and they sat outside and drank tea.', 'Blood, bandages, everything for a hospital. They had it with them, and they watched.', 'It is full of medicine. All this, and they just sat there with a clipboard.'],
  ['Bring it. Dr Farah was cutting up bedsheets this morning.', 'Take it, all of it. Dr Farah has been washing the same bandages for a week.', 'Then it is ours now. Dr Farah asked me for clean sheets this morning, to tear up.'],
  ['One. That is two hundred bandages, Raj.', 'That is one box. I could kiss you. Bring the next.', 'One. Do you know how many people that is, Raj?'],
  ['There are more of them, coming down the road behind you.', 'Behind you, on the road! They have not finished arriving!', 'More are coming, Raj. The whole road behind you is moving.'],
  ['That is all of it. Get in, get in!', 'That is the last one! In the car, now!', 'We have it all! Raj, get in!'],
  ['No. No, no, no. She has flooded. Half a minute, Raj!', 'Come on, come on… I have flooded her. I need half a minute!', 'She will not catch! I gave her too much, she only needs to clear. Half a minute, Raj!'],
  ['You can have half a minute. You can’t have more.', 'Half. I am counting, Tanvi.', 'Take your half a minute. I will be out here.'],
];

const LAST_NIGHT: Row[] = [
  ['The gate shuts behind the SUV with a hand’s width to spare. For the first time in an hour, it is quiet enough to hear the grass.', 'The gate closes so near behind the SUV that it takes the dust off the bumper. Then there is no sound at all, only crickets.', 'The SUV is through, and the gate is shut, and nobody was in the way. Now that the siren has stopped, you can hear the sea again.'],
  ['You did it. I heard it stop from up on the tower. What was in there?', 'It stopped, and my whole camp cheered in a whisper. What did you find?', 'I have never enjoyed a silence so much. Tell me what was in that lorry.'],
  ['Medicine, for Dr Farah. And this. It was on their table, on a clipboard.', 'Enough medicine for a month. And a clipboard. You will not like it, Major.', 'Boxes for Dr Farah. And this, Major. They were writing something down.'],
  ['Four hundred and twelve. That is us. They counted us.', 'Four hundred and twelve. That is everyone here. That is Lara.', 'They have counted us. Four hundred and twelve. They must have been here for days.'],
  ['Then they are waiting for a number. The siren is dead, but half the district was already walking, and dead men do not turn round.', 'And tonight was the test. We have stopped the siren, but they were on their way before it stopped. They will not turn back now.', 'So we are an experiment. And it has already started. The noise is off, but the dead are still coming the way they were facing.'],
  ['How long do we have?', 'When will they be here?', 'How far away are they?'],
  ['Long enough to wake everybody up.', 'Before it gets light. Go and knock on every tent.', 'An hour. Perhaps less. Ring the bell.'],
  ['They come to the fence in ones and twos, with whatever they have in their hands.', 'Nobody has to be asked. They come out of the tents with spades, with sticks, with saucepans.', 'One by one, the tents light up. People come to the fence, carrying the heaviest thing they own.'],
  ['Two thousand, nine hundred and four. You were nearly late, Papa.', 'Two thousand, eight hundred and ninety. I was going slowly, to help you.', 'I got to two thousand, nine hundred and fifty, Papa. I had to stop breathing.'],
  ['Nearly. Back to the tent, beta. Take Sheru. Start again from one.', 'That was clever. Now do it once more, beta, under the bed, with Sheru. Even slower.', 'You can breathe now. Go back in with Sheru, beta, and count me another one.'],
  ['All hands to the gate! Every one of them from here to the hills heard that siren, and they are still coming.', 'Everybody up, everybody to the gate! That siren called them from three districts, and this is where they are going!', 'To the gate, all of you! They are coming off the highway now, everything that siren woke!'],
  ['Boxes on the army truck, Raj! And one by your car!', 'We need cartridges, Raj! There are boxes on the army truck, and one more by your car!', 'Raj! Ammunition! Look on the army truck, and next to your car!'],
  ['That is the rifles fed.', 'They have enough now. Thank you!', 'That is all of them loaded.'],
  ['Keep them coming!', 'And the next one!', 'More! Bring more!'],
  ['Good. Now nobody shoots until I say.', 'Well done. Now, fingers off the triggers. We wait.', 'That will do. Hold your fire. Let them come close.'],
  ['Lara is with Dr Farah. Sheru is on her feet, and he won’t move. Go on. I have the wrench.', 'Lara is under the bed, and Dr Farah is sitting on it. I am staying here, Raj, so do not start. I brought the wrench.', 'She is all right. She is counting, and Sheru is lying across her feet. You take that side. I have got my wrench.'],
  ['Mine is done. Yours looks like knitting.', 'That is my side finished. What is that, Raj? A nest?', 'Mine will hold a bus. Yours will hold a goat.'],
  ['Here they come.', 'I see them.', 'That is them.'],
  ['Now! Pick your target! Raj, whatever gets past the rifles is yours!', 'Fire! Take your time, and do not waste one! Raj, you have the ones that get through!', 'Now, now, now! Aim for the front! Raj, if it reaches the wire, it is yours!'],
  ['The generator! It did not fail, Raj. The fuel line has been cut. Cut, with a knife!', 'It is the generator, Raj! Somebody has been at it! The fuel line is cut clean through!', 'Lights out! Raj, look at this pipe! This did not burst. This was cut!'],
  ['Cut by who?', 'Who would do that?', 'From inside the fence?'],
  ['She lives! Lights, lights, lights!', 'We have light! Look at them blink!', 'And there is the sun! Well done!'],
  ['It is my leg. It is only my leg. Stop looking at me like that and watch the lane.', 'It got my leg. I have another one. Eyes on the lane, Raj, not on me.', 'I can still shoot sitting down. Go on. Watch the lane.'],
  ['I saw him, Raj. By the generator. A man in a white suit. Inside my wire.', 'He ran past me, Raj. He was all in white, and he came from the generator. He is in here with us.', 'There is a man in a white suit in my camp. I saw him at the generator. I looked right at him.'],
  ['Papa! They are outside our tent! Sheru is growling!', 'Papa, something is scratching at the tent! Sheru won’t let me look!', 'They are here, Papa! I can see their feet under the tent!'],
  ['Get under the bed, beta. Papa is going to make a lot of noise.', 'Hands over your ears, beta. This will be loud.', 'Stay right under there, beta. I am coming, and I am coming loudly.'],
  ['Supper is served, you ugly devils!', 'The kitchen is closed! Get out of my kitchen!', 'You want something hot? Here is something hot!'],
  ['A white suit. A number on his chest. Nobody bit this one. He did it to himself.', 'That is him. There is a number on his suit, and a needle in his arm. He did this himself.', 'The suit, and a number, and not one bite on him. He chose this.'],
  ['The gate, Raj! He opened it from the inside! Winch it shut!', 'He left the gate open for them! Raj, the winch!', 'The gate is moving! He has let them in! Get to the winch, Raj!'],
  ['Shut! It is shut!', 'It is closed! It is holding!', 'That is it! Nobody else is coming in!'],
  ['Move over. I have a wrench, and I am very angry.', 'You take the left. I will take the ones that woke my daughter.', 'I heard that you needed a mechanic.'],
  ['Look at the sky, Tanvi. It is going grey.', 'Tanvi. I can see your face. It is getting light.', 'That is not a lamp, Tanvi. That is the morning.'],
  ['Sunrise. The dead lie along the wire like something the sea brought in. For a long time, nobody at the fence says anything at all.', 'The sun comes up over the hills, the way it always does. All along the wire, nothing moves. Somebody puts down a saucepan, very quietly.', 'It gets light over the water. The tide has gone out, and so have they. People stand at the fence, and hold on to it, and look.'],
  ['Is it morning? Sheru says that it is morning.', 'I finished counting, and nobody came, so I counted again. Is it over?', 'Papa? I can hear birds. Is it finished?'],
  ['It is morning, beta. It really is.', 'It is over. Come out here and look at the sun.', 'Those are real birds. Yes, beta. It is finished.'],
  ['The gate held, the wire held, and four hundred people are asking about breakfast. That is your doing, Raj. All of yours.', 'I have counted twice. Four hundred and twelve, and nobody missing. That is because of you, all of you.', 'Everyone who went to bed last night is alive this morning. I do not know how to thank a taxi driver for that.'],
  ['The one in the white suit had a card on him. No name. A number, a drawing of a ship, and one word. “Observer.”', 'We searched the man in white. There was a card in his pocket, with a ship on it, and a number. Under that, it says “Observer.”', 'He had no name on him. Only a card, with a ship, and a number, and “Observer.” That was his whole job. To watch.'],
  ['There were three chairs at that table. He was only one of them.', 'That is one. I counted three cups, Major.', 'Then there are two more somewhere, looking for a new place to sit.'],
  ['They wanted to know how long a camp can last. So I filled in their form.', 'I found a pen. It seemed a pity to leave their form unfinished.', 'Their form had one line left. I thought that they should have an answer.'],
];

const ROWS: Row[] = [
  ...DOG, ...HOSPITAL, ...FIRST_BLOCK, ...PUMP, ...TOP_OF_THE_GHAT, ...MARKET, ...TEA_STOP, ...SILENCE, ...KALE_AGAIN, ...NIGHT_DRIVE,
  ...GATES, ...INSIDE, ...SIREN, ...LAST_NIGHT,
];

export type OtherRoad = 'south' | 'coast';

/** What a road says in place of each line, by the line it replaces. */
export const TELLING: Readonly<Record<OtherRoad, ReadonlyMap<string, string>>> = {
  south: new Map(ROWS.flatMap(([n, s]) => (s ? [[n, s] as const] : []))),
  coast: new Map(ROWS.flatMap(([n, , c]) => (c ? [[n, c] as const] : []))),
};

/** The same stops in this road's own words: a copy, as the roads share many of the parts they are made of. */
export function retell<T>(road: OtherRoad, part: T): T {
  if (Array.isArray(part)) return part.map((p) => retell(road, p)) as T;
  if (!part || typeof part !== 'object') return part;
  return Object.fromEntries(Object.entries(part).map(([k, v]) => [k, k === 'text' && typeof v === 'string' ? TELLING[road].get(v) ?? v : retell(road, v)])) as T;
}
