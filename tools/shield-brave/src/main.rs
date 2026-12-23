use adblock::{engine::Engine, request::Request};
use std::{collections::BTreeSet, io::{self, Read}};

// Project only unconditional domain rules into the portable mobile & DNR index.
// Exclude hosts with scoped exceptions rather than broadening a partial rule.
fn main() {
    let mut source = String::new();
    io::stdin().read_to_string(&mut source).unwrap();
    let rules = source.lines().map(str::trim);
    let exceptions: Vec<_> = rules.clone().filter_map(|r| r.strip_prefix("@@||"))
        .filter_map(|r| r.split(['^','/','$']).next()).collect();
    let engine = Engine::new_with_list_text(source.clone());
    let mut hosts = BTreeSet::new();
    for host in rules.filter_map(|s| s.strip_prefix("||")?.strip_suffix('^')) {
        if host.len()>253 || host.matches('.').count()<2 ||
          !host.split('.').all(|s| !s.is_empty() && s.bytes().all(|b| b.is_ascii_lowercase()||b.is_ascii_digit()||b==b'-')) ||
          exceptions.iter().any(|e| *e==host || e.ends_with(&format!(".{host}")) || host.ends_with(&format!(".{e}"))) {continue}
        let url=format!("https://{host}/resource.js");
        if ["script","xmlhttprequest","ping"].iter().all(|t|
            Request::new(&url,"https://reader.example/",t,"GET").is_ok_and(|r| engine.check_network_request(&r).should_block())) {
            hosts.insert(host);
        }
    }
    assert!(hosts.len()>10000);
    for host in hosts {println!("{host}");}
}
