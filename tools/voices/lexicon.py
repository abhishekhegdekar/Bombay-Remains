"""How the names and Indian words are said, spelt in Hindi so they are read as at home.
The commonest ones are given as sounds, between slashes. The model has no ळ: write ल."""

WORDS = {
    'Raj': '/ɾˈaːʤ/', 'Tanvi': '/tˈʌnʋiː/', 'Lara': 'लारा', 'Sheru': 'शेरू', 'Kavita': '/kəʋˈɪtaː/', 'Mumbai': '/mʊmbˈaɪ/', 'Sion': 'सायन', 'Desai': 'देसाई',
    'Rathod': 'राठोड', 'Aai': 'आई', 'Aaji': 'आजी', 'Anand': 'आनंद', 'Anwar': 'अनवर', 'Arre': 'अरे', 'bhai': 'भाई', 'bhaiya': 'भैया', 'bhau': 'भाऊ',
    'Bhide': 'भिडे', 'Bhopal': 'भोपाल', 'Bhor': 'भोर', 'Bhosale': 'भोसले', 'chai': 'चाय', 'Chandwad': 'चांदवड', 'Chembur': 'चेंबूर', 'Chiplun': 'चिपलूण',
    'Chotu': 'छोटू', 'Deshmukh': 'देशमुख', 'dhaba': 'ढाबा', 'Dhule': 'धुले', 'Erandol': 'एरंडोल', 'Farah': 'फ़राह', 'Ganpat': 'गणपत', 'Ganpatipule': 'गणपतीपुले',
    'Ghataprabha': 'घटप्रभा', 'Ghoti': 'घोटी', 'Girna': 'गिरणा', 'Igatpuri': 'इगतपुरी', 'Jadhav': 'जाधव', 'Jaitapur': 'जैतापूर', 'jeera': 'जीरा', 'ji': 'जी',
    'Joshi': 'जोशी', 'kaali': 'काली', 'Kali': 'काली', 'peeli': 'पीली', 'Kabir': 'कबीर', 'Kagal': 'कागल', 'Kamshet': 'कामशेत', 'Karad': 'कराड', 'Karbude': 'करबुडे',
    'Karwar': 'कारवार', 'Kasara': 'कसारा', 'Kashedi': 'कशेडी', 'Khalapur': 'खालापूर', 'Khambatki': 'खंबाटकी', 'Khandala': 'खंडाला', 'Kolhapur': 'कोल्हापूर',
    'Konkan': 'कोंकण', 'Krishna': 'कृष्णा', 'Kulkarni': 'कुलकर्णी', 'laddoo': 'लड्डू', 'Latha': 'लता', 'Lonavala': 'लोनावला', 'Mahad': 'महाड', 'Malegaon': 'मालेगाव',
    'Margao': 'मडगाव', 'Meenu': 'मीनू', 'Mohit': 'मोहित', 'Moti': 'मोती', 'Mumma': 'मम्मा', 'Nagar': 'नगर', 'Nandu': 'नंदू', 'Panvel': 'पनवेल', 'Parola': 'पारोला',
    'Patil': 'पाटील', 'Priya': 'प्रिया', 'Pujari': 'पुजारी', 'Rajapur': 'राजापूर', 'Rane': 'राणे', 'Ranjit': 'रणजीत', 'Ratnagiri': 'रत्नागिरी', 'Rekha': 'रेखा',
    'Rohan': 'रोहन', 'Sahyadri': 'सह्याद्री', 'Sakharam': 'सखाराम', 'Salvi': 'सालवी', 'Sandeep': 'संदीप', 'Sarja': 'सर्जा', 'Satara': 'सातारा', 'Savitri': 'सावित्री',
    'Shahapur': 'शहापूर', 'Shalini': 'शालिनी', 'shehnai': 'शहनाई', 'Shetty': 'शेट्टी', 'Shinde': 'शिंदे', 'Shirdi': 'शिर्डी', 'Shirwal': 'शिरवल', 'Shukriya': 'शुक्रिया',
    'Sonali': 'सोनाली', 'Subedar': 'सूबेदार', 'Sunil': 'सुनील', 'Tapi': 'तापी', 'Vashi': 'वाशी', 'Vastad': 'वस्ताद', 'Vikram': 'विक्रम', 'Vikrant': 'विक्रांत',
    'Thane': 'ठाणे', 'Pune': 'पुणे', 'Nashik': 'नाशिक', 'beta': 'बेटा', 'kaka': 'काका', 'kaki': 'काकी', 'ghat': 'घाट', 'ghats': 'घाट', 'sahib': 'साहब', 'Kale': 'काले', 'Mane': 'माने',
    'Nair': 'नायर', 'Hanuman': 'हनुमान', 'Baba': 'बाबा', 'Nana': 'नाना', 'Tara': 'तारा', 'Veer': 'वीर', 'Imran': 'इमरान', 'Sana': 'सना', 'Havaldar': 'हवलदार',
    'Naik': 'नाइक', 'Pawar': 'पवार', 'Ramdas': 'रामदास', 'Kashibai': 'काशीबाई', 'Sunita': 'सुनीता', 'Aarav': 'आरव', 'Kamble': 'कांबले', 'Meera': 'मीरा',
    'Asmita': 'अस्मिता', 'Akola': 'अकोला', 'Baban': 'बबन', 'Tukaram': 'तुकाराम', 'Vaitarna': 'वैतरणा', 'Khalil': 'ख़लील', 'Chacha': 'चाचा', 'Nalini': 'नलिनी', 'chikki': 'चिक्की', 'Chikki': 'चिक्की',
    'Khopoli': 'खोपोली', 'Vishnu': 'विष्णू', 'Popat': 'पोपट', 'dada': 'दादा', 'Om': 'ओम', 'Kaka': 'काका',
}

# Read before the words above: figures, short forms and anything the reader stumbles on.
SAY = [
    (r'2:47', 'two forty-seven'), (r'\b1999\b', 'nineteen ninety-nine'), (r'\b1998\b', 'nineteen ninety-eight'), (r'\b1955\b', 'nineteen fifty-five'),
    (r'\b72\b', 'seventy-two'), (r'\b30\b', 'thirty'), (r'\bHold 4\b', 'Hold four'), (r'\bS([123])\b', lambda m: 'Ess ' + ['one', 'two', 'three'][int(m[1]) - 1]),
    (r'\bDr\b', 'Doctor'), (r'\bMr\b', 'Mister'), (r'\bMV\b', 'Em Vee'), (r'\bSUV\b', 'Ess You Vee'), (r'\bKulkarnis\b', 'Kulkarni family'),
    (r'\bNerina\b', 'Nereena'), (r'\bSiolim\b', 'Show-lim'), (r'\bCaetano\b', 'Kai-tah-no'),
    (r'EMERGENCY ALERT', 'Emergency alert'), (r'\bSUPPER\b', 'supper'), (r'^…', ''),
]
